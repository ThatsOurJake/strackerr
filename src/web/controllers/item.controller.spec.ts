import { BadRequestException } from "@nestjs/common";
import { MediaType } from "@prisma/client";
import type { Response } from "express";
import type { AuthenticatedUser } from "../../modules/auth/authenticated-user.interface";
import type { CollectionService } from "../../modules/collection/collection.service";
import { ItemController } from "./item.controller";

const user: AuthenticatedUser = { userId: "user-7", username: "sam", isAdmin: false };

const createDetail = () => ({
  id: "item-1",
  type: MediaType.MOVIE,
  title: "Arrival",
  sortTitle: "arrival",
  isSkeleton: false,
  createdByUserId: null,
  parentId: null,
  seasonNumber: null,
  episodeNumber: null,
  description: "Great sci-fi",
  imageUrl: null,
  imageSourceUrl: null,
  year: 2016,
  duration: null,
  createdAt: new Date("2026-08-01T00:00:00Z"),
  updatedAt: new Date("2026-08-02T00:00:00Z"),
  externalAliases: [
    {
      id: "alias-1",
      mediaItemId: "item-1",
      providerNamespace: "tmdb",
      externalId: "157336",
      createdAt: new Date("2026-08-01T00:00:00Z"),
    },
  ],
  mediaTags: [
    {
      tagId: "tag-1",
      source: "MANUAL",
      providerNamespace: "",
      tag: {
        id: "tag-1",
        userId: "user-7",
        normalizedKey: "sci-fi",
        displayName: "Sci-Fi",
        createdAt: new Date("2026-08-01T00:00:00Z"),
        updatedAt: new Date("2026-08-01T00:00:00Z"),
      },
    },
  ],
  logEntries: [
    {
      id: "log-1",
      userId: "user-7",
      mediaItemId: "item-1",
      loggedAt: new Date("2026-09-01T12:00:00Z"),
      duration: 120,
      description: null,
      platform: null,
      playerCount: null,
      won: null,
      source: "MANUAL",
      createdAt: new Date("2026-09-01T12:00:00Z"),
    },
  ],
  episodes: [],
});

describe("ItemController", () => {
  let findDetail: jest.Mock;
  let resolveItemId: jest.Mock;
  let findMergeCandidates: jest.Mock;
  let mergeItemsForUser: jest.Mock;
  let bulkEditItem: jest.Mock;
  let removeItemForUser: jest.Mock;
  let controller: ItemController;
  let response: { render: jest.Mock; status: jest.Mock; send: jest.Mock; redirect: jest.Mock };

  beforeEach(() => {
    findDetail = jest.fn().mockResolvedValue(createDetail());
    resolveItemId = jest.fn().mockResolvedValue("item-1");
    findMergeCandidates = jest.fn().mockResolvedValue([]);
    mergeItemsForUser = jest.fn().mockResolvedValue({ targetItemId: "item-2" });
    bulkEditItem = jest.fn().mockResolvedValue({ itemId: "item-1", stillAccessible: true });
    removeItemForUser = jest.fn().mockResolvedValue({ removed: true, itemTitle: "Arrival" });
    controller = new ItemController({
      findDetail,
      resolveItemId,
      findMergeCandidates,
      mergeItemsForUser,
      bulkEditItem,
      removeItemForUser,
    } as unknown as CollectionService);
    response = {
      render: jest.fn(),
      status: jest.fn().mockReturnThis(),
      send: jest.fn(),
      redirect: jest.fn(),
    };
  });

  it("renders a canonical item detail page", async () => {
    await controller.detail(
      "item-1",
      "Item changes saved",
      undefined,
      user,
      response as unknown as Response,
    );

    expect(findDetail).toHaveBeenCalledWith("user-7", "item-1");
    expect(response.render).toHaveBeenCalledWith(
      "collection/movie",
      expect.objectContaining({
        title: "Arrival",
        editUrl: "/items/item-1/edit",
        success: "Item changes saved",
      }),
    );
  });

  it("loads the edit screen with item data and cancel navigation", async () => {
    await controller.edit("item-1", user, response as unknown as Response);

    expect(response.render).toHaveBeenCalledWith(
      "items/edit",
      expect.objectContaining({
        cancelUrl: "/items/item-1",
        titleValue: "Arrival",
        hasHistoryRows: true,
      }),
    );
  });

  it("redirects a retired item URL to its surviving item", async () => {
    resolveItemId.mockResolvedValueOnce("item-2");

    await controller.detail(
      "retired-item",
      undefined,
      undefined,
      user,
      response as unknown as Response,
    );

    expect(response.redirect).toHaveBeenCalledWith("/items/item-2");
    expect(findDetail).not.toHaveBeenCalled();
  });

  it("confirms a merge using only source-selected metadata fields", async () => {
    const target = { ...createDetail(), id: "item-2", title: "Moonquest" };
    findDetail.mockResolvedValueOnce(target);
    resolveItemId.mockResolvedValueOnce("item-1");

    await controller.confirmMerge(
      "item-1",
      user,
      {
        targetId: "item-2",
        confirmTitle: "Moonquest",
        fieldSelection_title: "source:title",
        fieldSelection_description: "target:description",
        fieldSelection_year: "target:year",
        fieldSelection_duration: "target:duration",
        fieldSelection_artwork: "source:artwork",
        fieldSelection_isSkeleton: "target:isSkeleton",
      },
      response as unknown as Response,
    );

    expect(mergeItemsForUser).toHaveBeenCalledWith("user-7", {
      sourceId: "item-1",
      targetId: "item-2",
      sourceFields: ["title", "artwork"],
    });
    expect(response.redirect).toHaveBeenCalledWith("/items/item-2?success=Items%20merged");
  });

  it("saves metadata, selected removals, and aliases in one bulk call", async () => {
    await controller.save(
      "item-1",
      user,
      {
        title: "Arrival (2016)",
        description: "Updated",
        addTags: "sci-fi, first contact",
        removeTagIds: ["tag-1"],
        removeLogEntryIds: ["log-1", "log-2"],
        aliasRowKey: ["alias-1", "new-0"],
        aliasId: ["alias-1", ""],
        aliasProviderNamespace: ["tmdb", "imdb"],
        aliasExternalId: ["157336", "tt2543164"],
        aliasRemove: ["new-0"],
        mainGenre: " Sci-Fi ",
      },
      response as unknown as Response,
    );

    expect(bulkEditItem).toHaveBeenCalledWith("user-7", "item-1", {
      title: "Arrival (2016)",
      description: "Updated",
      addTags: ["sci-fi", "first contact"],
      removeTagIds: ["tag-1"],
      removeLogEntryIds: ["log-1", "log-2"],
      aliases: [
        {
          id: "alias-1",
          providerNamespace: "tmdb",
          externalId: "157336",
          remove: false,
        },
        {
          id: undefined,
          providerNamespace: "imdb",
          externalId: "tt2543164",
          remove: true,
        },
      ],
      mainGenre: "Sci-Fi",
    });
    expect(response.redirect).toHaveBeenCalledWith(
      "/items/item-1?success=Item%20changes%20saved",
    );
  });

  it("re-renders edit view with preserved state after validation failure", async () => {
    bulkEditItem.mockRejectedValue(new BadRequestException("Title is required"));

    await controller.save(
      "item-1",
      user,
      {
        title: "",
        description: "",
        removeLogEntryIds: "log-1",
        aliasRowKey: ["alias-1"],
        aliasId: ["alias-1"],
        aliasProviderNamespace: ["tmdb"],
        aliasExternalId: ["157336"],
      },
      response as unknown as Response,
    );

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.render).toHaveBeenCalledWith(
      "items/edit",
      expect.objectContaining({
        error: "Title is required",
        titleValue: "",
        selectedHistoryCount: 1,
      }),
    );
  });

  it("redirects to collection when save removes the user's last access to the item", async () => {
    bulkEditItem.mockResolvedValueOnce({ itemId: "item-1", stillAccessible: false });

    await controller.save(
      "item-1",
      user,
      {
        title: "Arrival",
        description: "",
        addTags: "",
      },
      response as unknown as Response,
    );

    expect(response.redirect).toHaveBeenCalledWith(
      "/collection?success=Item%20changes%20saved",
    );
  });

  it("removes the item and redirects to collection with a success message", async () => {
    await controller.remove(
      "item-1",
      user,
      { confirmTitle: "Arrival" },
      response as unknown as Response,
    );

    expect(removeItemForUser).toHaveBeenCalledWith("user-7", "item-1", "Arrival");
    expect(response.redirect).toHaveBeenCalledWith(
      "/collection?successCode=ITEM_REMOVED",
    );
  });

  it("redirects to collection with an error when item removal fails", async () => {
    removeItemForUser.mockResolvedValueOnce({ removed: false });

    await controller.remove(
      "item-1",
      user,
      { confirmTitle: "Wrong" },
      response as unknown as Response,
    );

    expect(response.redirect).toHaveBeenCalledWith(
      "/collection?errorCode=ITEM_REMOVE_FAILED",
    );
  });
  describe("movie to TV show conversion", () => {
    it("converts and opens the identify panel on the converted show", async () => {
      const convertMovieToTvShowForUser = jest.fn().mockResolvedValue({ itemId: "item-1", title: "Arrival", playCount: 2 });
      controller = new ItemController({ resolveItemId, convertMovieToTvShowForUser } as unknown as CollectionService);

      await controller.confirmConvert("item-1", user, response as unknown as Response);

      expect(convertMovieToTvShowForUser).toHaveBeenCalledWith("user-7", "item-1");
      const [url] = response.redirect.mock.calls[0];
      expect(url).toMatch(/^\/items\/item-1\?identify=1&success=/);
      expect(decodeURIComponent(url)).toContain("assign its 2 plays to episodes");
    });

    it("parses picked and typed episodes, skipping plays left unassigned", async () => {
      const assignShowPlaysForUser = jest.fn().mockResolvedValue({ assigned: 2, remaining: 1 });
      controller = new ItemController({ resolveItemId, assignShowPlaysForUser } as unknown as CollectionService);

      await controller.confirmAssignEpisodes("item-1", user, {
        _csrf: "token",
        "target_log-1": "ep-1",
        "target_log-2": "manual",
        "season_log-2": "2",
        "episode_log-2": "5",
        "target_log-3": "",
      }, response as unknown as Response);

      expect(assignShowPlaysForUser).toHaveBeenCalledWith("user-7", "item-1", [
        { logEntryId: "log-1", episodeId: "ep-1" },
        { logEntryId: "log-2", seasonNumber: 2, episodeNumber: 5 },
      ]);
      expect(decodeURIComponent(response.redirect.mock.calls[0][0])).toContain(
        "Assigned 2 plays to episodes. 1 still need an episode.",
      );
    });

    it("re-renders the assign page with the user's choices when a typed episode is incomplete", async () => {
      const assignShowPlaysForUser = jest.fn();
      findDetail.mockResolvedValueOnce({ ...createDetail(), type: MediaType.TV_SHOW });
      controller = new ItemController({ resolveItemId, findDetail, assignShowPlaysForUser } as unknown as CollectionService);

      await controller.confirmAssignEpisodes("item-1", user, {
        "target_log-1": "manual",
        "season_log-1": "1",
        "episode_log-1": "",
      }, response as unknown as Response);

      expect(assignShowPlaysForUser).not.toHaveBeenCalled();
      expect(response.status).toHaveBeenCalledWith(400);
      expect(response.render).toHaveBeenCalledWith("items/assign-episodes", expect.objectContaining({
        error: "Enter a season and episode number for each manually assigned play.",
        plays: [expect.objectContaining({ id: "log-1", manualSelected: true, seasonValue: "1" })],
      }));
    });
  });
});
