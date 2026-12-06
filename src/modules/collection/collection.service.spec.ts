import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { MediaItem, MediaType } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/database/prisma.service";
import { CollectionService } from "./collection.service";

const mediaItem = (id: string, title: string, overrides: Partial<MediaItem> = {}): MediaItem => ({
  id,
  type: MediaType.MOVIE,
  title,
  sortTitle: title,
  isSkeleton: false,
  createdByUserId: "user-2",
  parentId: null,
  seasonNumber: null,
  episodeNumber: null,
  description: null,
  imageUrl: null,
  imageSourceUrl: null,
  year: null,
  duration: null,
  mainGenre: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

describe("CollectionService", () => {
  let prisma: {
    $transaction: jest.Mock;
    mediaItem: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      delete: jest.Mock;
      deleteMany: jest.Mock;
      create: jest.Mock;
    };
    mediaAlias: { deleteMany: jest.Mock; updateMany: jest.Mock; create: jest.Mock };
    mediaItemTag: { findMany: jest.Mock; deleteMany: jest.Mock; createMany: jest.Mock };
    tag: { findMany: jest.Mock; create: jest.Mock };
    mediaExternalAlias: { findMany: jest.Mock; deleteMany: jest.Mock; createMany: jest.Mock; updateMany: jest.Mock };
    mediaExternalId: { findMany: jest.Mock; updateMany: jest.Mock; deleteMany: jest.Mock };
    mediaItemMergeRedirect: { findFirst: jest.Mock; updateMany: jest.Mock; create: jest.Mock };
    mediaItemMergeRedirectIdentity: { deleteMany: jest.Mock };
    logEntry: { deleteMany: jest.Mock; updateMany: jest.Mock; count: jest.Mock };
  };
  let service: CollectionService;
  let emit: jest.Mock;

  beforeEach(() => {
    prisma = {
      $transaction: jest.fn(),
      mediaItem: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
        create: jest.fn(),
      },
      mediaAlias: {
        deleteMany: jest.fn(),
        updateMany: jest.fn(),
        create: jest.fn(),
      },
      mediaItemTag: {
        findMany: jest.fn().mockResolvedValue([]),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        createMany: jest.fn(),
      },
      tag: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: "tag-created",
            userId: data.userId,
            normalizedKey: data.normalizedKey,
            displayName: data.displayName,
          })
        ),
      },
      mediaExternalAlias: {
        findMany: jest.fn(),
        deleteMany: jest.fn(),
        createMany: jest.fn(),
        updateMany: jest.fn(),
      },
      mediaExternalId: {
        findMany: jest.fn(),
        updateMany: jest.fn(),
        deleteMany: jest.fn(),
      },
      mediaItemMergeRedirect: {
        findFirst: jest.fn(),
        updateMany: jest.fn(),
        create: jest.fn(),
      },
      mediaItemMergeRedirectIdentity: {
        deleteMany: jest.fn(),
      },
      logEntry: {
        deleteMany: jest.fn(),
        updateMany: jest.fn(),
        count: jest.fn(),
      },
    };
    prisma.$transaction.mockImplementation(
      async (callback: (transaction: typeof prisma) => unknown) => callback(prisma),
    );
    emit = jest.fn();
    service = new CollectionService(
      prisma as unknown as PrismaService,
      { emit } as never,
    );
  });

  it("scopes collection items and rolls episode activity up to parent shows", async () => {
    prisma.mediaItem.findMany.mockResolvedValue([]);

    await service.findCollection("user-2", { type: MediaType.TV_SHOW });

    expect(prisma.mediaItem.findMany).toHaveBeenCalledWith({
      where: {
        type: MediaType.TV_SHOW,
        isSkeleton: undefined,
        createdByUserId: "user-2",
      },
    });
  });

  it("excludes music tracks from the default all collection query", async () => {
    prisma.mediaItem.findMany.mockResolvedValue([]);

    await service.findCollection("user-2", {});

    expect(prisma.mediaItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          type: { in: [MediaType.MOVIE, MediaType.TV_SHOW, MediaType.GAME, MediaType.BOARD_GAME] },
        }),
      }),
    );
  });

  it("sorts by sort title and classifies non-Latin and numeric titles under hash", async () => {
    prisma.mediaItem.findMany.mockResolvedValue([
      mediaItem("japanese", "七人の侍"),
      mediaItem("office", "The Office", { sortTitle: "Office, The" }),
      mediaItem("numbers", "2001", { sortTitle: "2001" }),
    ]);

    const page = await service.findCollection("user-2", {});

    expect(page.items.map((item) => item.id)).toEqual(["numbers", "office", "japanese"]);
    expect([...page.availableLetters]).toEqual(["#", "O"]);
  });

  it("resolves an episode detail request to its parent and authorizes through episode logs", async () => {
    prisma.mediaItem.findFirst
      .mockResolvedValueOnce({ id: "episode-1", type: MediaType.TV_EPISODE, parentId: "show-1" })
      .mockResolvedValueOnce({
        ...mediaItem("show-1", "Show", { type: MediaType.TV_SHOW }),
        logEntries: [],
        episodes: [{
          ...mediaItem("episode-1", "Pilot", { type: MediaType.TV_EPISODE, parentId: "show-1" }),
          logEntries: [{ id: "log-1" }],
        }],
      });

    const detail = await service.findDetail("user-2", "episode-1");

    expect(detail.id).toBe("show-1");
    expect(prisma.mediaItem.findFirst.mock.calls[1][0]).toMatchObject({
      where: { id: "show-1" },
      include: {
        logEntries: { where: { userId: "user-2" } },
        episodes: { include: { logEntries: { where: { userId: "user-2" } } } },
      },
    });
  });

  it("returns not found for a missing item and returns owned items", async () => {
    prisma.mediaItem.findFirst.mockResolvedValueOnce(null);
    await expect(service.findDetail("user-2", "missing")).rejects.toBeInstanceOf(NotFoundException);

    prisma.mediaItem.findFirst
      .mockResolvedValueOnce({ id: "movie-1", type: MediaType.MOVIE, parentId: null })
      .mockResolvedValueOnce({
        ...mediaItem("movie-1", "Private"),
        logEntries: [],
        episodes: [],
      });
    await expect(service.findDetail("user-2", "movie-1")).resolves.toEqual(
      expect.objectContaining({ id: "movie-1" }),
    );
  });

  it("allows detail access for identified items owned by the current user even without logs", async () => {
    prisma.mediaItem.findFirst
      .mockResolvedValueOnce({ id: "movie-1", type: MediaType.MOVIE, parentId: null })
      .mockResolvedValueOnce({
        ...mediaItem("movie-1", "Arrival", {
          isSkeleton: false,
          createdByUserId: "user-2",
        }),
        logEntries: [],
        episodes: [],
      });

    const detail = await service.findDetail("user-2", "movie-1");

    expect(detail.id).toBe("movie-1");
  });

  it("applies metadata updates, selected history removals, and aliases in one transaction", async () => {
    prisma.mediaItem.findFirst
      .mockResolvedValueOnce({ id: "movie-1", type: MediaType.MOVIE, parentId: null })
      .mockResolvedValueOnce({
        ...mediaItem("movie-1", "Arrival", { createdByUserId: "user-2" }),
        externalAliases: [{ id: "alias-1", providerNamespace: "tmdb", externalId: "157336" }],
        logEntries: [{ id: "log-1", userId: "user-2", loggedAt: new Date("2026-09-01T12:00:00Z") }],
        mediaTags: [{ tagId: "tag-1" }],
        episodes: [],
      });
    prisma.mediaExternalAlias.findMany
      .mockResolvedValueOnce([{ id: "alias-1" }])
      .mockResolvedValueOnce([]);
    prisma.mediaExternalId.findMany.mockResolvedValueOnce([]);
    prisma.logEntry.deleteMany.mockResolvedValueOnce({ count: 1 });
    prisma.mediaItemTag.deleteMany.mockResolvedValueOnce({ count: 1 });

    const result = await service.bulkEditItem("user-2", "movie-1", {
      title: "Arrival (2016)",
      description: "Updated",
      addTags: ["sci-fi"],
      removeTagIds: ["tag-1"],
      removeLogEntryIds: ["log-1"],
      aliases: [{ providerNamespace: "imdb", externalId: "tt2543164" }],
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.mediaItem.update).toHaveBeenCalledWith({
      where: { id: "movie-1" },
      data: expect.objectContaining({
        title: "Arrival (2016)",
        description: "Updated",
      }),
    });
    expect(prisma.logEntry.deleteMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["log-1"] },
        userId: "user-2",
      },
    });
    expect(prisma.mediaExternalAlias.deleteMany).toHaveBeenCalledWith({ where: { mediaItemId: "movie-1" } });
    expect(prisma.mediaExternalAlias.createMany).toHaveBeenCalledWith({
      data: [{ mediaItemId: "movie-1", userId: "user-2", providerNamespace: "imdb", externalId: "tt2543164" }],
    });
    expect(prisma.mediaItemTag.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: "user-2",
        mediaItemId: "movie-1",
        tagId: { in: ["tag-1"] },
      },
    });
    expect(result).toEqual({ itemId: "movie-1", stillAccessible: true });
  });

  it("saves a main genre only when it is one of the item's genres", async () => {
    const detail = {
      ...mediaItem("show-1", "Heartstopper", { type: MediaType.TV_SHOW, createdByUserId: "user-2" }),
      externalAliases: [],
      logEntries: [],
      mediaTags: [
        { tagId: "t1", source: "PROVIDER", isGenre: true, genreRank: 0, tag: { displayName: "Drama" } },
        { tagId: "t2", source: "PROVIDER", isGenre: false, genreRank: null, tag: { displayName: "lgbt" } },
        { tagId: "t3", source: "MANUAL", isGenre: false, genreRank: null, tag: { displayName: "Horror" } },
      ],
      episodes: [],
    };
    const input = { title: "Heartstopper", description: null, addTags: [], removeTagIds: [], removeLogEntryIds: [], aliases: [] };
    prisma.mediaItem.findFirst
      .mockResolvedValueOnce({ id: "show-1", type: MediaType.TV_SHOW, parentId: null })
      .mockResolvedValueOnce(detail)
      .mockResolvedValueOnce({ id: "show-1", type: MediaType.TV_SHOW, parentId: null })
      .mockResolvedValueOnce(detail);
    prisma.mediaExternalAlias.findMany.mockResolvedValue([]);
    prisma.mediaExternalId.findMany.mockResolvedValue([]);

    await service.bulkEditItem("user-2", "show-1", { ...input, mainGenre: "LGBTQ+" });

    expect(prisma.mediaItem.update).toHaveBeenCalledWith({
      where: { id: "show-1" },
      data: expect.objectContaining({ mainGenre: "LGBTQ+" }),
    });
    await expect(service.bulkEditItem("user-2", "show-1", { ...input, mainGenre: "Horror" }))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects removal of unauthorized history rows", async () => {
    prisma.mediaItem.findFirst
      .mockResolvedValueOnce({ id: "movie-1", type: MediaType.MOVIE, parentId: null })
      .mockResolvedValueOnce({
        ...mediaItem("movie-1", "Arrival", { createdByUserId: "user-2" }),
        externalAliases: [],
        logEntries: [{ id: "log-1", userId: "user-2", loggedAt: new Date("2026-09-01T12:00:00Z") }],
        mediaTags: [],
        episodes: [],
      });

    await expect(
      service.bulkEditItem("user-2", "movie-1", {
        title: "Arrival",
        description: null,
        addTags: [],
        removeTagIds: [],
        removeLogEntryIds: ["log-foreign"],
        aliases: [],
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects alias conflicts without applying partial writes", async () => {
    prisma.mediaItem.findFirst
      .mockResolvedValueOnce({ id: "movie-1", type: MediaType.MOVIE, parentId: null })
      .mockResolvedValueOnce({
        ...mediaItem("movie-1", "Arrival", { createdByUserId: "user-2" }),
        externalAliases: [],
        logEntries: [],
        mediaTags: [],
        episodes: [],
      });
    prisma.mediaExternalAlias.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ providerNamespace: "imdb", externalId: "tt2543164" }]);

    await expect(
      service.bulkEditItem("user-2", "movie-1", {
        title: "Arrival",
        description: null,
        addTags: [],
        removeTagIds: [],
        removeLogEntryIds: [],
        aliases: [{ providerNamespace: "imdb", externalId: "tt2543164" }],
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.mediaItem.update).not.toHaveBeenCalled();
    expect(prisma.logEntry.deleteMany).not.toHaveBeenCalled();
  });

  it("removes a user's item activity in one transaction and deletes owned items", async () => {
    prisma.mediaItem.findFirst
      .mockResolvedValueOnce({ id: "show-1", type: MediaType.TV_SHOW, parentId: null })
      .mockResolvedValueOnce({
        ...mediaItem("show-1", "Severance", { type: MediaType.TV_SHOW, createdByUserId: "user-2" }),
        externalAliases: [],
        externalIds: [],
        logEntries: [{ id: "log-1", userId: "user-2", loggedAt: new Date("2026-09-01T12:00:00Z") }],
        episodes: [
          {
            ...mediaItem("episode-1", "S1E1", {
              type: MediaType.TV_EPISODE,
              parentId: "show-1",
              seasonNumber: 1,
              episodeNumber: 1,
            }),
            logEntries: [{ id: "log-2", userId: "user-2", loggedAt: new Date("2026-09-02T12:00:00Z") }],
          },
        ],
      });
    prisma.logEntry.deleteMany.mockResolvedValueOnce({ count: 2 });
    prisma.mediaItem.deleteMany.mockResolvedValueOnce({ count: 2 });

    const result = await service.removeItemForUser("user-2", "show-1", "Severance");

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.logEntry.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: "user-2",
        mediaItemId: { in: ["show-1", "episode-1"] },
      },
    });
    expect(prisma.mediaItem.deleteMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["show-1", "episode-1"] },
        createdByUserId: "user-2",
      },
    });
    expect(emit).toHaveBeenCalledWith("log.entry.changed", { userId: "user-2" });
    expect(result).toEqual({ removed: true, itemTitle: "Severance" });
  });

  it("returns not found style result when the user has no access", async () => {
    prisma.mediaItem.findFirst.mockResolvedValueOnce(null);

    const result = await service.removeItemForUser("user-2", "missing", "Missing");

    expect(result).toEqual({ removed: false });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it("does not report success when another user owns all activity", async () => {
    prisma.mediaItem.findFirst.mockResolvedValueOnce(null);

    const result = await service.removeItemForUser("user-2", "movie-1", "Arrival");

    expect(result).toEqual({ removed: false });
    expect(emit).not.toHaveBeenCalled();
  });

  it("requires an exact title confirmation before deleting", async () => {
    prisma.mediaItem.findFirst
      .mockResolvedValueOnce({ id: "movie-1", type: MediaType.MOVIE, parentId: null })
      .mockResolvedValueOnce({
        ...mediaItem("movie-1", "Arrival", { createdByUserId: "user-2" }),
        externalAliases: [],
        externalIds: [],
        logEntries: [{ id: "log-1", userId: "user-2", loggedAt: new Date("2026-09-01T12:00:00Z") }],
        episodes: [],
      });

    const result = await service.removeItemForUser("user-2", "movie-1", "arrival");

    expect(result).toEqual({ removed: false });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("moves a source item's active relations and records a redirect", async () => {
    const source = {
      ...mediaItem("source-1", "Moonquest [yogscast]", { createdByUserId: "user-2" }),
      aliases: [],
      externalIds: [{ provider: "steam", externalId: "620" }],
      externalAliases: [{ providerNamespace: "playnite", externalId: "moonquest-yogscast" }],
      mediaTags: [],
      logEntries: [{ id: "log-1" }],
      episodes: [],
    };
    const target = {
      ...mediaItem("target-1", "Moonquest", { createdByUserId: "user-2" }),
      aliases: [],
      externalIds: [],
      externalAliases: [],
      mediaTags: [],
      logEntries: [],
      episodes: [],
    };
    prisma.mediaItem.findMany.mockResolvedValue([source, target]);

    const result = await service.mergeItemsForUser("user-2", {
      sourceId: "source-1",
      targetId: "target-1",
      sourceFields: ["title", "artwork"],
    });

    expect(prisma.mediaExternalId.updateMany).toHaveBeenCalledWith({
      where: { mediaItemId: "source-1", userId: "user-2" },
      data: { mediaItemId: "target-1" },
    });
    expect(prisma.mediaExternalAlias.updateMany).toHaveBeenCalledWith({
      where: { mediaItemId: "source-1", userId: "user-2" },
      data: { mediaItemId: "target-1" },
    });
    expect(prisma.logEntry.updateMany).toHaveBeenCalledWith({
      where: { mediaItemId: "source-1", userId: "user-2" },
      data: { mediaItemId: "target-1" },
    });
    expect(prisma.mediaAlias.create).toHaveBeenCalledWith({
      data: {
        userId: "user-2",
        mediaItemId: "target-1",
        alias: "moonquest yogscast",
      },
    });
    expect(prisma.mediaItemMergeRedirect.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user-2",
        sourceMediaItemId: "source-1",
        sourceTitle: "Moonquest [yogscast]",
        targetMediaItemId: "target-1",
      }),
    });
    expect(prisma.mediaItem.delete).toHaveBeenCalledWith({ where: { id: "source-1" } });
    expect(emit).toHaveBeenCalledWith("media.item.changed", { userId: "user-2" });
    expect(emit).toHaveBeenCalledWith("log.entry.changed", { userId: "user-2" });
    expect(result).toEqual({
      sourceItemId: "source-1",
      targetItemId: "target-1",
      deletedMediaItemIds: ["source-1"],
    });
  });

  it("resolves a retired item id to its surviving item", async () => {
    prisma.mediaItem.findFirst.mockResolvedValueOnce(null);
    prisma.mediaItemMergeRedirect.findFirst.mockResolvedValueOnce({
      targetMediaItemId: "target-1",
    });

    await expect(service.resolveItemId("user-2", "retired-1")).resolves.toBe("target-1");
    expect(prisma.mediaItemMergeRedirect.findFirst).toHaveBeenCalledWith({
      where: { sourceMediaItemId: "retired-1", userId: "user-2" },
      select: { targetMediaItemId: true },
    });
  });

  it("consolidates matching TV episodes without discarding their activity rows", async () => {
    const episode = (id: string, title: string) => ({
      ...mediaItem(id, title, {
        type: MediaType.TV_EPISODE,
        createdByUserId: "user-2",
        parentId: id === "source-episode" ? "source-show" : "target-show",
        seasonNumber: 1,
        episodeNumber: 1,
      }),
      aliases: [],
      externalIds: [],
      externalAliases: [],
      mediaTags: [],
      logEntries: [{ id: `${id}-log` }],
    });
    const source = {
      ...mediaItem("source-show", "Show A", { type: MediaType.TV_SHOW, createdByUserId: "user-2" }),
      aliases: [],
      externalIds: [],
      externalAliases: [],
      mediaTags: [],
      logEntries: [],
      episodes: [episode("source-episode", "Source pilot")],
    };
    const target = {
      ...mediaItem("target-show", "Show B", { type: MediaType.TV_SHOW, createdByUserId: "user-2" }),
      aliases: [],
      externalIds: [],
      externalAliases: [],
      mediaTags: [],
      logEntries: [],
      episodes: [episode("target-episode", "Target pilot")],
    };
    prisma.mediaItem.findMany.mockResolvedValue([source, target]);

    const result = await service.mergeItemsForUser("user-2", {
      sourceId: "source-show",
      targetId: "target-show",
      sourceFields: [],
    });

    expect(prisma.logEntry.updateMany).toHaveBeenCalledWith({
      where: { mediaItemId: "source-episode", userId: "user-2" },
      data: { mediaItemId: "target-episode" },
    });
    expect(prisma.mediaItem.delete).toHaveBeenCalledWith({ where: { id: "source-episode" } });
    expect(result.deletedMediaItemIds).toEqual(["source-show", "source-episode"]);
    expect(emit).toHaveBeenCalledWith("media.item.deleted", { mediaItemId: "source-episode" });
  });
  describe("converting a movie to a TV show", () => {
    it("clears movie provider identity, keeps plays, and marks the show unidentified", async () => {
      prisma.mediaItem.findFirst.mockResolvedValueOnce({ id: "movie-1", type: MediaType.MOVIE, title: "Lupin" });
      prisma.logEntry.count.mockResolvedValueOnce(4);

      const result = await service.convertMovieToTvShowForUser("user-2", "movie-1");

      expect(prisma.mediaItem.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: "movie-1", createdByUserId: "user-2" },
      }));
      expect(prisma.mediaExternalId.deleteMany).toHaveBeenCalledWith({
        where: { mediaItemId: "movie-1", userId: "user-2" },
      });
      expect(prisma.mediaItemTag.deleteMany).toHaveBeenCalledWith({
        where: { mediaItemId: "movie-1", userId: "user-2", source: "PROVIDER" },
      });
      expect(prisma.mediaItemMergeRedirectIdentity.deleteMany).toHaveBeenCalledWith({
        where: { kind: "CANONICAL", redirect: { userId: "user-2", targetMediaItemId: "movie-1" } },
      });
      expect(prisma.mediaItem.update).toHaveBeenCalledWith({
        where: { id: "movie-1" },
        data: { type: MediaType.TV_SHOW, isSkeleton: true, duration: null, mainGenre: null },
      });
      expect(prisma.logEntry.updateMany).not.toHaveBeenCalled();
      expect(prisma.logEntry.deleteMany).not.toHaveBeenCalled();
      expect(emit).toHaveBeenCalledWith("log.entry.changed", { userId: "user-2" });
      expect(result).toEqual({ itemId: "movie-1", title: "Lupin", playCount: 4 });
    });

    it("rejects items that are not movies or not owned", async () => {
      prisma.mediaItem.findFirst.mockResolvedValueOnce({ id: "game-1", type: MediaType.GAME, title: "Hades" });
      await expect(service.convertMovieToTvShowForUser("user-2", "game-1")).rejects.toThrow(BadRequestException);

      prisma.mediaItem.findFirst.mockResolvedValueOnce(null);
      await expect(service.convertMovieToTvShowForUser("user-2", "other")).rejects.toThrow(NotFoundException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe("assigning show plays to episodes", () => {
    const show = (overrides: Record<string, unknown> = {}) => ({
      id: "show-1",
      type: MediaType.TV_SHOW,
      title: "Lupin",
      logEntries: [{ id: "log-1" }, { id: "log-2" }, { id: "log-3" }],
      episodes: [{ id: "ep-1", seasonNumber: 1, episodeNumber: 1, duration: 47 }],
      ...overrides,
    });

    beforeEach(() => {
      prisma.logEntry.updateMany.mockResolvedValue({ count: 1 });
    });

    it("moves plays onto picked or numbered episodes using the episode runtime", async () => {
      prisma.mediaItem.findFirst.mockResolvedValueOnce(show());
      prisma.mediaItem.create.mockResolvedValueOnce({ id: "ep-new", seasonNumber: 1, episodeNumber: 2, duration: null });

      const result = await service.assignShowPlaysForUser("user-2", "show-1", [
        { logEntryId: "log-1", episodeId: "ep-1" },
        { logEntryId: "log-2", seasonNumber: 1, episodeNumber: 2 },
      ]);

      expect(prisma.logEntry.updateMany).toHaveBeenNthCalledWith(1, {
        where: { id: "log-1", userId: "user-2", mediaItemId: "show-1" },
        data: { mediaItemId: "ep-1", duration: 47 },
      });
      expect(prisma.mediaItem.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          title: "Lupin S1E2",
          type: MediaType.TV_EPISODE,
          isSkeleton: true,
          parentId: "show-1",
          createdByUserId: "user-2",
          seasonNumber: 1,
          episodeNumber: 2,
        }),
      }));
      // A skeleton episode has no runtime, so the play keeps its own duration.
      expect(prisma.logEntry.updateMany).toHaveBeenNthCalledWith(2, {
        where: { id: "log-2", userId: "user-2", mediaItemId: "show-1" },
        data: { mediaItemId: "ep-new" },
      });
      expect(result).toEqual({ assigned: 2, remaining: 1 });
    });

    it("reuses an existing episode for a typed season and episode", async () => {
      prisma.mediaItem.findFirst.mockResolvedValueOnce(show());

      await service.assignShowPlaysForUser("user-2", "show-1", [
        { logEntryId: "log-1", seasonNumber: 1, episodeNumber: 1 },
      ]);

      expect(prisma.mediaItem.create).not.toHaveBeenCalled();
      expect(prisma.logEntry.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: { mediaItemId: "ep-1", duration: 47 },
      }));
    });

    it("rejects plays or episodes that don't belong to the show", async () => {
      prisma.mediaItem.findFirst.mockResolvedValueOnce(show());
      await expect(service.assignShowPlaysForUser("user-2", "show-1", [
        { logEntryId: "someone-elses-log", episodeId: "ep-1" },
      ])).rejects.toThrow(ForbiddenException);

      prisma.mediaItem.findFirst.mockResolvedValueOnce(show());
      await expect(service.assignShowPlaysForUser("user-2", "show-1", [
        { logEntryId: "log-1", episodeId: "other-show-episode" },
      ])).rejects.toThrow(ForbiddenException);

      prisma.mediaItem.findFirst.mockResolvedValueOnce(show());
      await expect(service.assignShowPlaysForUser("user-2", "show-1", [
        { logEntryId: "log-1", seasonNumber: 1, episodeNumber: 0 },
      ])).rejects.toThrow(BadRequestException);

      prisma.mediaItem.findFirst.mockResolvedValueOnce(show({ type: MediaType.MOVIE }));
      await expect(service.assignShowPlaysForUser("user-2", "show-1", [
        { logEntryId: "log-1", episodeId: "ep-1" },
      ])).rejects.toThrow(BadRequestException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("rolls back when a play was moved concurrently", async () => {
      prisma.mediaItem.findFirst.mockResolvedValueOnce(show());
      prisma.logEntry.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(service.assignShowPlaysForUser("user-2", "show-1", [
        { logEntryId: "log-1", episodeId: "ep-1" },
      ])).rejects.toThrow(ConflictException);
    });
  });
});
