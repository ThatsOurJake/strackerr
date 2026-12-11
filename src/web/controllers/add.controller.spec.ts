import { LogSource, MediaType } from "@prisma/client";
import type { Response } from "express";
import type { ActivityService } from "../../modules/activity/activity.service";
import type { AuthenticatedUser } from "../../modules/auth/authenticated-user.interface";
import type { EpisodeSyncService } from "../../modules/media/episode-sync.service";
import type { MediaService } from "../../modules/media/media.service";
import type { MetadataService } from "../../modules/metadata/metadata.service";
import { AddController } from "./add.controller";

jest.mock("@paralleldrive/cuid2", () => ({ createId: jest.fn() }));

const user: AuthenticatedUser = { userId: "user-1", username: "tester", isAdmin: false };

describe("AddController", () => {
  let mediaService: {
    findById: jest.Mock;
    hasUserAccess: jest.Mock;
    searchTvShowCandidatesForUser: jest.Mock;
    findOrCreateSkeleton: jest.Mock;
    findOrCreateEpisodeSkeleton: jest.Mock;
    findOrCreateIdentified: jest.Mock;
  };
  let getProviderForUser: jest.Mock;
  let syncShow: jest.Mock;
  let createLog: jest.Mock;
  let controller: AddController;
  let response: { redirect: jest.Mock; render: jest.Mock; status: jest.Mock };

  beforeEach(() => {
    mediaService = {
      findById: jest.fn(),
      hasUserAccess: jest.fn(),
      searchTvShowCandidatesForUser: jest.fn(),
      findOrCreateSkeleton: jest.fn(),
      findOrCreateEpisodeSkeleton: jest.fn(),
      findOrCreateIdentified: jest.fn(),
    };
    getProviderForUser = jest.fn().mockResolvedValue({
      provider: {
        getById: jest.fn().mockResolvedValue({
          title: "Severance",
          type: MediaType.TV_SHOW,
        }),
      },
      apiKey: "tmdb-key",
    });
    syncShow = jest.fn().mockResolvedValue(undefined);
    createLog = jest.fn();
    controller = new AddController(
      { getProviderForUser } as unknown as MetadataService,
      mediaService as unknown as MediaService,
      { create: createLog } as unknown as ActivityService,
      { syncShow } as unknown as EpisodeSyncService,
    );
    response = {
      redirect: jest.fn(),
      render: jest.fn(),
      status: jest.fn().mockReturnThis(),
    };
  });

  it("syncs a selected TV show before rendering, including when selected again", async () => {
    mediaService.findOrCreateIdentified.mockResolvedValue({
      id: "show-1",
      title: "Severance",
      type: MediaType.TV_SHOW,
    });
    syncShow.mockImplementation(async () => {
      await Promise.resolve();
      expect(response.render).not.toHaveBeenCalled();
    });

    for (let selection = 0; selection < 2; selection += 1) {
      response.render.mockClear();
      await controller.confirm(
        { type: MediaType.TV_EPISODE, provider: "tmdb", externalId: "tv:95396" },
        user,
        response as unknown as Response,
      );

      expect(syncShow).toHaveBeenLastCalledWith(
        "show-1",
        "tmdb",
        "tv:95396",
        "tmdb-key",
        "user-1",
      );
      expect(response.render).toHaveBeenCalledWith(
        "partials/add-entry-form",
        expect.objectContaining({ mediaItemId: "show-1", isTvEpisode: true }),
      );
    }

    expect(syncShow).toHaveBeenCalledTimes(2);
  });

  it("does not sync episodes when selecting a movie", async () => {
    mediaService.findOrCreateIdentified.mockResolvedValue({
      id: "movie-1",
      title: "Movie",
      type: MediaType.MOVIE,
    });

    await controller.confirm(
      { type: MediaType.MOVIE, provider: "tmdb", externalId: "movie:1" },
      user,
      response as unknown as Response,
    );

    expect(syncShow).not.toHaveBeenCalled();
    expect(response.render).toHaveBeenCalledWith(
      "partials/add-entry-form",
      expect.objectContaining({ mediaItemId: "movie-1", isMovie: true }),
    );
  });

  it("creates an episode child under a selected show and logs it", async () => {
    mediaService.findById.mockResolvedValue({
      id: "show-1",
      type: MediaType.TV_SHOW,
      title: "Severance",
      isSkeleton: false,
      createdByUserId: "user-1",
    });
    mediaService.hasUserAccess.mockResolvedValue(true);
    mediaService.findOrCreateEpisodeSkeleton.mockResolvedValue({
      id: "episode-1",
      type: MediaType.TV_EPISODE,
      duration: 48,
    });

    await controller.submit(
      {
        type: MediaType.TV_EPISODE,
        mediaItemId: "show-1",
        title: "Severance",
        loggedAt: "2026-08-28",
        seasonNumber: "1",
        episodeNumber: "3",
        description: "Great episode",
      },
      user,
      response as unknown as Response,
    );

    expect(mediaService.findOrCreateEpisodeSkeleton).toHaveBeenCalledWith(
      "show-1",
      "Severance",
      1,
      3,
      "user-1",
    );
    expect(createLog).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaItemId: "episode-1",
        duration: 48,
        description: "Great episode",
      }),
      "user-1",
      LogSource.MANUAL,
    );
    expect(response.redirect).toHaveBeenCalledWith("/history");
  });

  it("creates a new show when no existing show is selected", async () => {
    mediaService.findOrCreateSkeleton.mockResolvedValue({
      id: "show-new",
      type: MediaType.TV_SHOW,
      title: "Severance",
      isSkeleton: true,
      createdByUserId: "user-1",
    });
    mediaService.findOrCreateEpisodeSkeleton.mockResolvedValue({
      id: "episode-1",
      type: MediaType.TV_EPISODE,
      duration: 50,
    });

    await controller.submit(
      {
        type: MediaType.TV_EPISODE,
        title: "Severance",
        loggedAt: "2026-08-28",
        seasonNumber: "1",
        episodeNumber: "1",
      },
      user,
      response as unknown as Response,
    );

    expect(mediaService.findOrCreateSkeleton).toHaveBeenCalledWith(
      "Severance",
      MediaType.TV_SHOW,
      "user-1",
    );
    expect(mediaService.findOrCreateEpisodeSkeleton).toHaveBeenCalledWith(
      "show-new",
      "Severance",
      1,
      1,
      "user-1",
    );
    expect(createLog).toHaveBeenCalled();
    expect(response.redirect).toHaveBeenCalledWith("/history");
  });

  it("attaches an episode to a selected existing show", async () => {
    mediaService.findById.mockResolvedValue({
      id: "show-1",
      type: MediaType.TV_SHOW,
      title: "Severance",
      isSkeleton: true,
      createdByUserId: "user-1",
    });
    mediaService.hasUserAccess.mockResolvedValue(true);
    mediaService.findOrCreateEpisodeSkeleton.mockResolvedValue({
      id: "episode-1",
      type: MediaType.TV_EPISODE,
      duration: 50,
    });

    await controller.submit(
      {
        type: MediaType.TV_EPISODE,
        title: "Severance",
        existingShowId: "show-1",
        loggedAt: "2026-08-28",
        seasonNumber: "2",
        episodeNumber: "1",
      },
      user,
      response as unknown as Response,
    );

    expect(mediaService.findOrCreateSkeleton).not.toHaveBeenCalled();
    expect(mediaService.findOrCreateEpisodeSkeleton).toHaveBeenCalledWith(
      "show-1",
      "Severance",
      2,
      1,
      "user-1",
    );
    expect(createLog).toHaveBeenCalledWith(
      expect.objectContaining({ mediaItemId: "episode-1" }),
      "user-1",
      LogSource.MANUAL,
    );
    expect(response.redirect).toHaveBeenCalledWith("/history");
  });

  it("allows season 0 for special episodes", async () => {
    mediaService.findById.mockResolvedValue({
      id: "show-1",
      type: MediaType.TV_SHOW,
      title: "Severance",
      isSkeleton: false,
      createdByUserId: "user-1",
    });
    mediaService.hasUserAccess.mockResolvedValue(true);
    mediaService.findOrCreateEpisodeSkeleton.mockResolvedValue({
      id: "episode-special-1",
      type: MediaType.TV_EPISODE,
      duration: 45,
    });

    await controller.submit(
      {
        type: MediaType.TV_EPISODE,
        mediaItemId: "show-1",
        title: "Severance",
        loggedAt: "2026-08-28",
        seasonNumber: "0",
        episodeNumber: "1",
      },
      user,
      response as unknown as Response,
    );

    expect(mediaService.findOrCreateEpisodeSkeleton).toHaveBeenCalledWith(
      "show-1",
      "Severance",
      0,
      1,
      "user-1",
    );
    expect(response.redirect).toHaveBeenCalledWith("/history");
  });

  it("renders an inline error when a game has no duration", async () => {
    await controller.submit(
      {
        type: MediaType.GAME,
        title: "Hades",
        loggedAt: "2026-08-28",
        platform: "Steam",
      },
      user,
      response as unknown as Response,
    );

    expect(createLog).not.toHaveBeenCalled();
    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.render).toHaveBeenCalledWith(
      "add",
      expect.objectContaining({
        entryForm: expect.objectContaining({ error: "Duration is required for games" }),
      }),
    );
  });
});
