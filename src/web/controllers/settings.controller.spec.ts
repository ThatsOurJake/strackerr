import { GUARDS_METADATA } from "@nestjs/common/constants";
import type { Response } from "express";
import type { AppCacheService } from "../../infrastructure/cache/app-cache.service";
import type { ImageCleanupService } from "../../infrastructure/jobs/image-cleanup.service";
import type { OrphanedItemCleanupService } from "../../infrastructure/jobs/orphaned-item-cleanup.service";
import type { OrphanedTagCleanupService } from "../../infrastructure/jobs/orphaned-tag-cleanup.service";
import type { AuthenticatedUser } from "../../modules/auth/authenticated-user.interface";
import { AdminGuard } from "../../modules/auth/guards/admin.guard";
import { JwtAuthGuard } from "../../modules/auth/guards/jwt-auth.guard";
import type { MetadataService } from "../../modules/metadata/metadata.service";
import type { PendingIdentificationService } from "../../modules/media/pending-identification.service";
import type { UsersService } from "../../modules/users/users.service";
import { SettingsWebController } from "./settings.controller";

jest.mock("@paralleldrive/cuid2", () => ({
  createId: jest.fn(() => "mock-cuid-id"),
}));

const user: AuthenticatedUser = {
  userId: "user-1",
  username: "tester",
  isAdmin: true,
};
const nonAdminUser: AuthenticatedUser = {
  userId: "user-2",
  username: "member",
  isAdmin: false,
};
const providerKeys = [{ provider: "tmdb", configured: true }];

describe("SettingsWebController", () => {
  let usersService: {
    listProviderKeysForUser: jest.Mock;
    findById: jest.Mock;
    upsertMetadataKey: jest.Mock;
    deleteMetadataKey: jest.Mock;
    regenerateApiKey: jest.Mock;
    getSetting: jest.Mock;
    upsertSetting: jest.Mock;
    verifyPassword: jest.Mock;
    changePassword: jest.Mock;
  };
  let metadataService: {
    getProvider: jest.Mock;
    getProviderOptions: jest.Mock;
    getProviderSettingKey: jest.Mock;
  };
  let clearForUser: jest.Mock;
  let startCleanup: jest.Mock;
  let startOrphanedCleanup: jest.Mock;
  let startOrphanedTagCleanup: jest.Mock;
  let pendingIdentification: {
    start: jest.Mock;
    stop: jest.Mock;
    getStatus: jest.Mock;
    countPending: jest.Mock;
  };
  let controller: SettingsWebController;
  let response: { render: jest.Mock };

  beforeEach(() => {
    usersService = {
      listProviderKeysForUser: jest.fn().mockResolvedValue(providerKeys),
      findById: jest.fn().mockResolvedValue({ username: "tester" }),
      upsertMetadataKey: jest.fn(),
      deleteMetadataKey: jest.fn(),
      regenerateApiKey: jest.fn(),
      getSetting: jest.fn().mockResolvedValue(undefined),
      upsertSetting: jest.fn(),
      verifyPassword: jest.fn().mockResolvedValue(true),
      changePassword: jest.fn(),
    };
    metadataService = {
      getProvider: jest.fn(),
      getProviderOptions: jest.fn((mediaType: string, anime = false) => {
        const providerByType: Record<string, string> = {
          MOVIE: "tmdb",
          TV_SHOW: "tmdb",
          GAME: "igdb",
          BOARD_GAME: "bgg",
          MUSIC_TRACK: "musicbrainz",
        };
        if (anime) {
          return [
            { name: "anilist", label: "AniList" },
            { name: "tmdb", label: "TMDB" },
          ];
        }
        const provider = providerByType[mediaType];
        return [{ name: provider, label: provider }];
      }),
      getProviderSettingKey: jest.fn(
        (mediaType: string, anime = false) =>
          `metadata-provider:${mediaType}${anime ? ":anime" : ""}`,
      ),
    };
    clearForUser = jest.fn();
    startCleanup = jest.fn().mockReturnValue(true);
    startOrphanedCleanup = jest.fn().mockReturnValue(true);
    startOrphanedTagCleanup = jest.fn().mockReturnValue(true);
    pendingIdentification = {
      start: jest.fn().mockReturnValue(true),
      stop: jest.fn().mockReturnValue(true),
      getStatus: jest.fn().mockReturnValue({ state: "idle" }),
      countPending: jest.fn().mockResolvedValue(3),
    };
    controller = new SettingsWebController(
      usersService as unknown as UsersService,
      { clearForUser } as unknown as AppCacheService,
      metadataService as unknown as MetadataService,
      {
        startCleanup,
        getStatus: jest.fn().mockReturnValue({ state: "idle" }),
      } as unknown as ImageCleanupService,
      {
        startCleanup: startOrphanedCleanup,
        getStatus: jest.fn().mockReturnValue({ state: "idle" }),
      } as unknown as OrphanedItemCleanupService,
      {
        startCleanup: startOrphanedTagCleanup,
        getStatus: jest.fn().mockReturnValue({ state: "idle" }),
      } as unknown as OrphanedTagCleanupService,
      pendingIdentification as unknown as PendingIdentificationService,
    );
    response = { render: jest.fn() };
  });

  it("applies authentication at the controller level and admin checks on global maintenance routes", () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, SettingsWebController)).toEqual(
      [JwtAuthGuard],
    );

    expect(
      Reflect.getMetadata(
        GUARDS_METADATA,
        SettingsWebController.prototype.cleanupImages,
      ),
    ).toEqual([AdminGuard]);
    expect(
      Reflect.getMetadata(
        GUARDS_METADATA,
        SettingsWebController.prototype.cleanupOrphanedItems,
      ),
    ).toEqual([AdminGuard]);
    expect(
      Reflect.getMetadata(
        GUARDS_METADATA,
        SettingsWebController.prototype.cleanupOrphanedTags,
      ),
    ).toEqual([AdminGuard]);
  });

  it("renders the requested tab without exposing credential values", async () => {
    await controller.getSettings(
      "providers",
      response as unknown as Response,
      user,
    );

    expect(usersService.listProviderKeysForUser).toHaveBeenCalledWith("user-1");
    expect(response.render).toHaveBeenCalledWith(
      "settings",
      expect.objectContaining({
        activeTab: "providers",
        username: "tester",
        isAdmin: true,
        providerCredentials: expect.arrayContaining([
          expect.objectContaining({ provider: "tmdb", configured: true }),
          expect.objectContaining({ provider: "bgg", configured: false }),
        ]),
      }),
    );
    expect(JSON.stringify(response.render.mock.calls[0])).not.toContain(
      "secret",
    );
  });

  it("falls back to the account tab for an unknown tab", async () => {
    await controller.getSettings(
      "unknown",
      response as unknown as Response,
      user,
    );

    expect(response.render).toHaveBeenCalledWith(
      "settings",
      expect.objectContaining({ activeTab: "account" }),
    );
  });

  it("renders maintenance for non-admin users with admin visibility disabled", async () => {
    usersService.findById.mockResolvedValue({ username: "member" });

    await controller.getSettings(
      "maintenance",
      response as unknown as Response,
      nonAdminUser,
    );

    expect(response.render).toHaveBeenCalledWith(
      "settings",
      expect.objectContaining({
        activeTab: "maintenance",
        isAdmin: false,
      }),
    );
  });

  it("starts pending identification for the signed-in user only and shows the pending count", async () => {
    await controller.startPendingIdentification(response as unknown as Response, nonAdminUser);

    expect(pendingIdentification.start).toHaveBeenCalledWith("user-2");
    expect(pendingIdentification.countPending).toHaveBeenCalledWith("user-2");
    expect(response.render).toHaveBeenCalledWith(
      "settings",
      expect.objectContaining({
        activeTab: "maintenance",
        pendingIdentificationCount: 3,
        success: "Identifying pending items in the background",
      }),
    );
  });

  it("reports when pending identification is already running or not running", async () => {
    pendingIdentification.start.mockReturnValue(false);
    pendingIdentification.stop.mockReturnValue(false);

    await controller.startPendingIdentification(response as unknown as Response, user);
    await controller.stopPendingIdentification(response as unknown as Response, user);

    expect(response.render).toHaveBeenNthCalledWith(
      1,
      "settings",
      expect.objectContaining({ error: "Pending identification is already running" }),
    );
    expect(response.render).toHaveBeenNthCalledWith(
      2,
      "settings",
      expect.objectContaining({ error: "Pending identification is not running" }),
    );
  });

  it("validates and saves provider preferences for every media type", async () => {
    await controller.saveProviderPreferences(
      {
        movieProvider: "tmdb",
        tvShowProvider: "tmdb",
        animeProvider: "anilist",
        gameProvider: "igdb",
        boardGameProvider: "bgg",
        musicTrackProvider: "musicbrainz",
      },
      response as unknown as Response,
      user,
    );

    expect(metadataService.getProvider).toHaveBeenCalledTimes(6);
    expect(usersService.upsertSetting).toHaveBeenCalledTimes(6);
    expect(usersService.upsertSetting).toHaveBeenCalledWith(
      "user-1",
      "metadata-provider:TV_SHOW:anime",
      "anilist",
    );
  });

  it("trims and saves a BoardGameGeek key", async () => {
    await controller.saveBggKey(
      { key: " bgg-secret " },
      response as unknown as Response,
      user,
    );

    expect(usersService.upsertMetadataKey).toHaveBeenCalledWith(
      "user-1",
      "bgg",
      "bgg-secret",
    );
    expect(response.render).toHaveBeenCalledWith(
      "settings",
      expect.objectContaining({ success: "BoardGameGeek API key saved" }),
    );
  });

  it("requires explicit confirmation before removing credentials", async () => {
    await controller.deleteProviderKey(
      "tmdb",
      {},
      response as unknown as Response,
      user,
    );

    expect(usersService.deleteMetadataKey).not.toHaveBeenCalled();
    expect(response.render).toHaveBeenCalledWith(
      "settings",
      expect.objectContaining({
        error: "Confirm credential removal before continuing",
      }),
    );
  });

  it("removes a supported provider after confirmation", async () => {
    await controller.deleteProviderKey(
      "tmdb",
      { confirmRemoval: "yes" },
      response as unknown as Response,
      user,
    );

    expect(usersService.deleteMetadataKey).toHaveBeenCalledWith(
      "user-1",
      "tmdb",
    );
  });

  it("does not verify or change a mismatched new password", async () => {
    await controller.changePassword(
      {
        currentPassword: "current-password",
        newPassword: "new-password",
        confirmPassword: "different-password",
      },
      response as unknown as Response,
      user,
    );

    expect(usersService.verifyPassword).not.toHaveBeenCalled();
    expect(usersService.changePassword).not.toHaveBeenCalled();
    expect(response.render).toHaveBeenCalledWith(
      "settings",
      expect.objectContaining({
        passwordErrors: { confirmPassword: "New passwords do not match" },
      }),
    );
  });

  it("leaves the password unchanged when the current password is incorrect", async () => {
    usersService.verifyPassword.mockResolvedValue(false);

    await controller.changePassword(
      {
        currentPassword: "wrong-password",
        newPassword: "new-password",
        confirmPassword: "new-password",
      },
      response as unknown as Response,
      user,
    );

    expect(usersService.changePassword).not.toHaveBeenCalled();
    expect(response.render).toHaveBeenCalledWith(
      "settings",
      expect.objectContaining({
        passwordErrors: { currentPassword: "Current password is incorrect" },
      }),
    );
  });

  it("changes a valid password for the signed-in account", async () => {
    await controller.changePassword(
      {
        currentPassword: "current-password",
        newPassword: "new-password",
        confirmPassword: "new-password",
      },
      response as unknown as Response,
      user,
    );

    expect(usersService.verifyPassword).toHaveBeenCalledWith(
      "user-1",
      "current-password",
    );
    expect(usersService.changePassword).toHaveBeenCalledWith(
      "user-1",
      "new-password",
    );
  });

  it("clears only the authenticated user's cache", async () => {
    await controller.clearCache(response as unknown as Response, user);

    expect(clearForUser).toHaveBeenCalledWith("user-1");
  });

  it("starts unused image cleanup without awaiting the job", async () => {
    await controller.cleanupImages(response as unknown as Response, user);

    expect(startCleanup).toHaveBeenCalledTimes(1);
    expect(response.render).toHaveBeenCalledWith(
      "settings",
      expect.objectContaining({ success: "Unused image cleanup started" }),
    );
  });

  it("reports when image cleanup is already running", async () => {
    startCleanup.mockReturnValue(false);

    await controller.cleanupImages(response as unknown as Response, user);

    expect(response.render).toHaveBeenCalledWith(
      "settings",
      expect.objectContaining({
        error: "Unused image cleanup is already running",
      }),
    );
  });

  it("starts orphaned item cleanup without awaiting the job", async () => {
    await controller.cleanupOrphanedItems(
      response as unknown as Response,
      user,
    );

    expect(startOrphanedCleanup).toHaveBeenCalledTimes(1);
    expect(response.render).toHaveBeenCalledWith(
      "settings",
      expect.objectContaining({ success: "Orphaned item cleanup started" }),
    );
  });

  it("reports when orphaned item cleanup is already running", async () => {
    startOrphanedCleanup.mockReturnValue(false);

    await controller.cleanupOrphanedItems(
      response as unknown as Response,
      user,
    );

    expect(response.render).toHaveBeenCalledWith(
      "settings",
      expect.objectContaining({
        error: "Orphaned item cleanup is already running",
      }),
    );
  });

  it("starts orphaned tag cleanup without awaiting the job", async () => {
    await controller.cleanupOrphanedTags(
      response as unknown as Response,
      user,
    );

    expect(startOrphanedTagCleanup).toHaveBeenCalledTimes(1);
    expect(response.render).toHaveBeenCalledWith(
      "settings",
      expect.objectContaining({ success: "Orphaned tag cleanup started" }),
    );
  });

  it("reports when orphaned tag cleanup is already running", async () => {
    startOrphanedTagCleanup.mockReturnValue(false);

    await controller.cleanupOrphanedTags(
      response as unknown as Response,
      user,
    );

    expect(response.render).toHaveBeenCalledWith(
      "settings",
      expect.objectContaining({
        error: "Orphaned tag cleanup is already running",
      }),
    );
  });
});
