import { MediaType } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/database/prisma.service";
import { createActivityEntry } from "../../test-utils/activity-entry.factory";
import type { ActivityService } from "../activity/activity.service";
import { WrappedService } from "./wrapped.service";
import type { TvRewatchService } from "./tv-rewatch.service";

describe("WrappedService", () => {
  let findByUser: jest.Mock;
  let logEntryFindMany: jest.Mock;
  let tagFindMany: jest.Mock;
  let service: WrappedService;
  let findRewatches: jest.Mock;

  beforeEach(() => {
    findByUser = jest.fn().mockResolvedValue([]);
    logEntryFindMany = jest.fn().mockResolvedValue([]);
    tagFindMany = jest.fn().mockResolvedValue([]);
    findRewatches = jest.fn().mockResolvedValue([]);
    service = new WrappedService(
      { findByUser } as unknown as ActivityService,
      {
        logEntry: { findMany: logEntryFindMany },
        mediaItemTag: { findMany: tagFindMany },
      } as unknown as PrismaService,
      { findRewatches } as unknown as TvRewatchService,
    );
  });

  describe("yearOverviews", () => {
    const row = (loggedAt: Date, duration: number | null, type: MediaType) => ({ loggedAt, duration, mediaItem: { type } });
    const rows = [
      row(new Date(2024, 3, 1), 60, MediaType.MOVIE),
      row(new Date(2026, 1, 1), 30, MediaType.GAME),
      row(new Date(2024, 5, 1), 45, MediaType.TV_EPISODE),
      row(new Date(2024, 5, 2), 45, MediaType.TV_EPISODE),
      row(new Date(2022, 0, 1), null, MediaType.BOARD_GAME),
    ];

    it("summarises each past year and only includes the current year in December", async () => {
      logEntryFindMany.mockResolvedValue(rows);

      await expect(service.yearOverviews("user-2", new Date(2026, 10, 30))).resolves.toEqual([
        { year: 2024, isYearToDate: false, minutes: 150, sessions: 3, topSeries: "tv" },
        { year: 2022, isYearToDate: false, minutes: 0, sessions: 1, topSeries: "boardgame" },
      ]);
      await expect(service.availableYears("user-2", new Date(2026, 11, 1))).resolves.toEqual([2026, 2024, 2022]);
      expect(logEntryFindMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ userId: "user-2", excludeFromStats: false }),
      }));
    });
  });

  it("loads history up to today for the current year and compares with the same window last year", async () => {
    const now = new Date(2026, 11, 5, 9);
    findByUser.mockResolvedValue([
      createActivityEntry("now", MediaType.GAME, { loggedAt: new Date(2026, 5, 1), duration: 100 }),
      createActivityEntry("same-window", MediaType.GAME, { loggedAt: new Date(2025, 10, 1), duration: 40 }),
      createActivityEntry("after-window", MediaType.GAME, { loggedAt: new Date(2025, 11, 20), duration: 500 }),
    ]);

    const summary = await service.buildWrapped("user-2", 2026, now);

    expect(findByUser).toHaveBeenCalledWith("user-2", { dateTo: new Date(2026, 11, 5, 23, 59, 59, 999) });
    expect(summary?.comparison).toMatchObject({ previousYear: 2025, previousMinutes: 40 });
    expect(summary?.isYearToDate).toBe(true);
  });

  it("covers full calendar years for past years and returns null without activity", async () => {
    await expect(service.buildWrapped("user-2", 2024, new Date(2026, 11, 5))).resolves.toBeNull();

    expect(findByUser).toHaveBeenCalledWith("user-2", { dateTo: new Date(2024, 11, 31, 23, 59, 59, 999) });
    expect(tagFindMany).not.toHaveBeenCalled();
  });

  it("builds a summary with user-scoped genres, firsts, taste genres, and comparison, ignoring stats-excluded entries", async () => {
    findByUser.mockResolvedValue([
      createActivityEntry("old-ep", MediaType.TV_EPISODE, {
        loggedAt: new Date(2022, 0, 1),
        excludeFromStats: true,
        parentId: "andor",
        parentTitle: "Andor",
      }),
      createActivityEntry("g0", MediaType.GAME, { loggedAt: new Date(2023, 4, 1), duration: 40 }),
      createActivityEntry("e1", MediaType.TV_EPISODE, {
        loggedAt: new Date(2024, 0, 1, 20),
        duration: 50,
        parentId: "andor",
        parentTitle: "Andor",
      }),
      createActivityEntry("g1", MediaType.GAME, { mediaItemId: "hades", loggedAt: new Date(2024, 0, 2), duration: 90 }),
      createActivityEntry("t1", MediaType.MUSIC_TRACK, { mediaItemId: "song", loggedAt: new Date(2024, 0, 3), duration: 3 }),
      createActivityEntry("x1", MediaType.GAME, { loggedAt: new Date(2024, 0, 4), duration: 999, excludeFromStats: true }),
    ]);
    tagFindMany.mockResolvedValue([
      { mediaItemId: "andor", isGenre: true, genreRank: 0, mediaItem: { type: MediaType.TV_SHOW, mainGenre: null }, tag: { displayName: "Sci-Fi & Fantasy" } },
      { mediaItemId: "andor", isGenre: false, genreRank: null, mediaItem: { type: MediaType.TV_SHOW, mainGenre: null }, tag: { displayName: "based on novel or book" } },
      { mediaItemId: "andor", isGenre: false, genreRank: null, mediaItem: { type: MediaType.TV_SHOW, mainGenre: null }, tag: { displayName: "lgbt" } },
      { mediaItemId: "hades", isGenre: true, genreRank: 0, mediaItem: { type: MediaType.GAME, mainGenre: "Fantasy" }, tag: { displayName: "Role-playing (RPG)" } },
      { mediaItemId: "hades", isGenre: true, genreRank: 1, mediaItem: { type: MediaType.GAME, mainGenre: "Fantasy" }, tag: { displayName: "Fantasy" } },
      { mediaItemId: "song", isGenre: true, genreRank: 0, mediaItem: { type: MediaType.MUSIC_TRACK, mainGenre: null }, tag: { displayName: "synthwave" } },
    ]);
    findRewatches.mockResolvedValue([{ id: "andor", title: "Andor", count: 1 }]);

    const summary = await service.buildWrapped("user-2", 2024, new Date(2026, 11, 5));

    expect(tagFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: "user-2", mediaItemId: { in: ["andor", "hades", "song"] }, source: "PROVIDER" },
    }));
    expect(summary).toMatchObject({
      year: 2024,
      isYearToDate: false,
      totals: { minutes: 143, sessions: 3, activeDays: 3, distinctItems: 3 },
      firsts: { newCount: 2, returningCount: 1, topNewDiscovery: { item: { id: "hades" } } },
      genres: [
        { name: "Fantasy", minutes: 90 },
        { name: "Sci-Fi", minutes: 50 },
        { name: "Electronic", minutes: 3 },
      ],
      subgenres: [
        { name: "RPG", minutes: 90 },
        { name: "Fantasy", minutes: 50 },
        { name: "LGBTQ+", minutes: 50 },
      ],
      genreOfYear: {
        name: "Fantasy",
        kind: "main",
        minutes: 140,
        byType: [{ key: "tv", items: 1 }, { key: "game", items: 1 }],
      },
      tastes: [
        { key: "music", genre: "Electronic" },
        { key: "tv", genre: "Sci-Fi" },
        { key: "game", genre: "Fantasy" },
      ],
      highlights: { tv: { rewatches: [{ id: "andor", title: "Andor", count: 1 }] } },
    });
    expect(findRewatches).toHaveBeenCalledWith("user-2", {
      from: new Date(2024, 0, 1), to: new Date(2024, 11, 31, 23, 59, 59, 999),
    });
  });

  it("never gives consecutive years the same persona, consistently across pages", () => {
    const gameYear = (year: number) =>
      createActivityEntry(`g-${year}`, MediaType.GAME, { mediaItemId: "game", loggedAt: new Date(year, 2, 2), duration: 60 });
    const history = [2021, 2022, 2023, 2025].map(gameYear);
    const now = new Date(2026, 11, 5);

    const titles = [2021, 2022, 2023, 2025].map((year) => WrappedService.resolvePersona(
      history.filter((entry) => entry.loggedAt.getFullYear() <= year),
      year,
      now,
    ).key);

    expect(titles).toEqual(["controller-champion", "main-character", "controller-champion", "controller-champion"]);
  });
});
