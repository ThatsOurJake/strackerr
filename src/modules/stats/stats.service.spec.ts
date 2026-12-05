import { MediaType } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/database/prisma.service";
import { createActivityEntry } from "../../test-utils/activity-entry.factory";
import type { ActivityService } from "../activity/activity.service";
import { DateRange, StatsPeriodSlug, StatsService } from "./stats.service";

describe("StatsService", () => {
  let findByUser: jest.Mock;
  let tagFindMany: jest.Mock;
  let service: StatsService;

  beforeEach(() => {
    findByUser = jest.fn().mockResolvedValue([]);
    tagFindMany = jest.fn().mockResolvedValue([]);
    service = new StatsService(
      { findByUser } as unknown as ActivityService,
      { mediaItemTag: { findMany: tagFindMany } } as unknown as PrismaService,
    );
  });

  describe("resolveDateRange", () => {
    const now = new Date(2026, 7, 19, 12, 30);
    const cases: Array<{
      slug: StatsPeriodSlug;
      from: Date | null;
      to: Date | null;
    }> = [
        { slug: "this-week", from: new Date(2026, 7, 17), to: new Date(2026, 7, 19, 23, 59, 59, 999) },
        { slug: "last-week", from: new Date(2026, 7, 10), to: new Date(2026, 7, 16, 23, 59, 59, 999) },
        { slug: "last-30-days", from: new Date(2026, 6, 21), to: new Date(2026, 7, 19, 23, 59, 59, 999) },
        { slug: "last-3-months", from: new Date(2026, 4, 19), to: new Date(2026, 7, 19, 23, 59, 59, 999) },
        { slug: "last-6-months", from: new Date(2026, 1, 19), to: new Date(2026, 7, 19, 23, 59, 59, 999) },
        { slug: "this-year", from: new Date(2026, 0, 1), to: new Date(2026, 7, 19, 23, 59, 59, 999) },
        { slug: "last-year", from: new Date(2025, 0, 1), to: new Date(2025, 11, 31, 23, 59, 59, 999) },
        { slug: "all-time", from: null, to: null },
      ];

    it.each(cases)("resolves $slug boundaries", ({ slug, from, to }) => {
      const range = service.resolveDateRange(slug, now);

      if (!from || !to) {
        expect(range).toBeNull();
        return;
      }

      expect(range).toEqual({ from, to });
    });
  });

  it("scopes aggregation queries to the requested user and date range", async () => {
    const range = { from: new Date(2026, 7, 17), to: new Date(2026, 7, 19) };

    await service.totalTimeByType("user-2", range);

    expect(findByUser).toHaveBeenCalledWith("user-2", {
      dateFrom: range.from,
      dateTo: range.to,
      excludeStatsExcluded: true,
    });
  });

  it("totals time by media type", async () => {
    findByUser.mockResolvedValue([
      createActivityEntry("movie-1", MediaType.MOVIE, { loggedAt: new Date(2026, 7, 18), duration: 90 }),
      createActivityEntry("movie-2", MediaType.MOVIE, { loggedAt: new Date(2026, 7, 19), duration: 30 }),
      createActivityEntry("game", MediaType.GAME, { loggedAt: new Date(2026, 7, 19), duration: 60 }),
    ]);

    await expect(service.totalTimeByType("user-1", null)).resolves.toEqual({
      MOVIE: 120,
      GAME: 60,
    });
  });

  it("orders and limits top items by total time", async () => {
    findByUser.mockResolvedValue([
      createActivityEntry("movie-1", MediaType.MOVIE, { loggedAt: new Date(2026, 7, 18), duration: 50, mediaItemId: "movie" }),
      createActivityEntry("movie-2", MediaType.MOVIE, { loggedAt: new Date(2026, 7, 19), duration: 60, mediaItemId: "movie" }),
      createActivityEntry("game", MediaType.GAME, { loggedAt: new Date(2026, 7, 19), duration: 100, mediaItemId: "game" }),
    ]);

    const items = await service.topItems("user-1", null, 1);

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ totalMinutes: 110, mediaItem: { id: "movie" } });
  });

  it("aggregates tv episodes under their parent show in top items", async () => {
    findByUser.mockResolvedValue([
      createActivityEntry("episode-1", MediaType.TV_EPISODE, {
        loggedAt: new Date(2026, 7, 18),
        duration: 40,
        mediaItemId: "episode-1",
        parentId: "show-severance",
        parentTitle: "Severance",
      }),
      createActivityEntry("episode-2", MediaType.TV_EPISODE, {
        loggedAt: new Date(2026, 7, 19),
        duration: 50,
        mediaItemId: "episode-2",
        parentId: "show-severance",
        parentTitle: "Severance",
      }),
      createActivityEntry("movie", MediaType.MOVIE, {
        loggedAt: new Date(2026, 7, 19),
        duration: 80,
        mediaItemId: "movie-1",
      }),
    ]);

    const items = await service.topItems("user-1", null, 2);

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      totalMinutes: 90,
      mediaItem: {
        id: "show-severance",
        type: MediaType.TV_SHOW,
        title: "Severance",
      },
    });
    expect(items[1]).toMatchObject({
      totalMinutes: 80,
      mediaItem: { id: "movie-1" },
    });
  });

  describe("genreBreakdown", () => {
    it("ranks genres across media types, splits time by type and rolls episodes up to shows", async () => {
      const range = { from: new Date(2026, 11, 1), to: new Date(2026, 11, 5) };
      findByUser.mockResolvedValue([
        ...[40, 50, 30].map((duration, index) =>
          createActivityEntry(`episode-${index}`, MediaType.TV_EPISODE, {
            duration,
            parentId: "show",
            parentTitle: "The Show",
          }),
        ),
        createActivityEntry("movie", MediaType.MOVIE, { mediaItemId: "movie", duration: 90 }),
        createActivityEntry("other-movie", MediaType.MOVIE, { mediaItemId: "other-movie", duration: 10 }),
        createActivityEntry("game", MediaType.GAME, { mediaItemId: "game", duration: 60 }),
        createActivityEntry("no-duration", MediaType.MOVIE, { mediaItemId: "no-duration", duration: null }),
        createActivityEntry("untagged", MediaType.MOVIE, { mediaItemId: "untagged", duration: 500 }),
      ]);
      tagFindMany.mockResolvedValue([
        { mediaItemId: "show", isGenre: true, genreRank: 0, mediaItem: { type: MediaType.TV_SHOW, mainGenre: null }, tag: { displayName: "Drama" } },
        { mediaItemId: "show", isGenre: true, genreRank: 1, mediaItem: { type: MediaType.TV_SHOW, mainGenre: null }, tag: { displayName: "Science Fiction" } },
        { mediaItemId: "show", isGenre: false, genreRank: null, mediaItem: { type: MediaType.TV_SHOW, mainGenre: null }, tag: { displayName: "lgbt" } },
        { mediaItemId: "movie", isGenre: true, genreRank: 0, mediaItem: { type: MediaType.MOVIE, mainGenre: null }, tag: { displayName: "Drama" } },
        { mediaItemId: "movie", isGenre: true, genreRank: 1, mediaItem: { type: MediaType.MOVIE, mainGenre: null }, tag: { displayName: "Sci-Fi" } },
        { mediaItemId: "other-movie", isGenre: true, genreRank: 0, mediaItem: { type: MediaType.MOVIE, mainGenre: "Sci-Fi" }, tag: { displayName: "Drama" } },
        { mediaItemId: "other-movie", isGenre: true, genreRank: 1, mediaItem: { type: MediaType.MOVIE, mainGenre: "Sci-Fi" }, tag: { displayName: "Sci-Fi" } },
        { mediaItemId: "game", isGenre: true, genreRank: 0, mediaItem: { type: MediaType.GAME, mainGenre: "Adventure" }, tag: { displayName: "Role-playing (RPG)" } },
        { mediaItemId: "game", isGenre: true, genreRank: 1, mediaItem: { type: MediaType.GAME, mainGenre: "Adventure" }, tag: { displayName: "Adventure" } },
        { mediaItemId: "no-duration", isGenre: true, genreRank: 0, mediaItem: { type: MediaType.MOVIE, mainGenre: null }, tag: { displayName: "Horror" } },
      ]);

      const breakdown = await service.genreBreakdown("user-2", range);

      expect(breakdown).toEqual([
        {
          name: "Drama", minutes: 220, items: 3, previousMinutes: null,
          byType: [{ type: MediaType.TV_SHOW, minutes: 120 }, { type: MediaType.MOVIE, minutes: 100 }],
        },
        {
          name: "Sci-Fi", minutes: 220, items: 3, previousMinutes: null,
          byType: [{ type: MediaType.TV_SHOW, minutes: 120 }, { type: MediaType.MOVIE, minutes: 100 }],
        },
        {
          name: "LGBTQ+", minutes: 120, items: 1, previousMinutes: null,
          byType: [{ type: MediaType.TV_SHOW, minutes: 120 }],
        },
        {
          name: "Adventure", minutes: 60, items: 1, previousMinutes: null,
          byType: [{ type: MediaType.GAME, minutes: 60 }],
        },
        {
          name: "RPG", minutes: 60, items: 1, previousMinutes: null,
          byType: [{ type: MediaType.GAME, minutes: 60 }],
        },
      ]);
      expect(findByUser).toHaveBeenCalledTimes(1);
      expect(findByUser).toHaveBeenCalledWith("user-2", {
        dateFrom: range.from,
        dateTo: range.to,
        excludeStatsExcluded: true,
      });
      expect(tagFindMany).toHaveBeenCalledWith(expect.objectContaining({
        where: {
          userId: "user-2",
          mediaItemId: { in: ["show", "movie", "other-movie", "game", "no-duration", "untagged"] },
          source: "PROVIDER",
        },
      }));
    });

    it("compares top genres with the previous period", async () => {
      const range = { from: new Date(2026, 11, 1), to: new Date(2026, 11, 5) };
      const previousRange = { from: new Date(2026, 10, 24), to: new Date(2026, 10, 28) };
      findByUser
        .mockResolvedValueOnce([
          createActivityEntry("drama", MediaType.MOVIE, { mediaItemId: "drama", duration: 90 }),
          createActivityEntry("horror", MediaType.MOVIE, { mediaItemId: "horror", duration: 30 }),
          createActivityEntry("comedy", MediaType.MOVIE, { mediaItemId: "comedy", duration: 20 }),
        ])
        .mockResolvedValueOnce([
          createActivityEntry("old-drama", MediaType.MOVIE, { mediaItemId: "drama", duration: 30 }),
          createActivityEntry("old-horror", MediaType.MOVIE, { mediaItemId: "horror", duration: 100 }),
          createActivityEntry("old-comedy", MediaType.MOVIE, { mediaItemId: "comedy", duration: 20 }),
          createActivityEntry("western", MediaType.MOVIE, { mediaItemId: "western", duration: 500 }),
        ]);
      tagFindMany.mockResolvedValue(["drama", "horror", "comedy", "western"].map((id) => ({
        mediaItemId: id,
        isGenre: true,
        genreRank: 0,
        mediaItem: { type: MediaType.MOVIE, mainGenre: null },
        tag: { displayName: id[0].toUpperCase() + id.slice(1) },
      })));

      const breakdown = await service.genreBreakdown("user-2", range, previousRange);

      expect(breakdown.map(({ name, minutes, previousMinutes }) => ({ name, minutes, previousMinutes }))).toEqual([
        { name: "Drama", minutes: 90, previousMinutes: 30 },
        { name: "Horror", minutes: 30, previousMinutes: 100 },
        { name: "Comedy", minutes: 20, previousMinutes: 20 },
      ]);
      expect(findByUser).toHaveBeenCalledWith("user-2", {
        dateFrom: previousRange.from,
        dateTo: previousRange.to,
        excludeStatsExcluded: true,
      });
    });

    it("discards all but the top five combined genres", async () => {
      const names = ["Action", "Comedy", "Drama", "Horror", "Romance", "Thriller"];
      findByUser.mockResolvedValue(names.map((name, index) =>
        createActivityEntry(name, MediaType.MOVIE, { mediaItemId: name, duration: index + 1 }),
      ));
      tagFindMany.mockResolvedValue(names.map((name) => ({
        mediaItemId: name,
        isGenre: true,
        genreRank: 0,
        mediaItem: { type: MediaType.MOVIE, mainGenre: null },
        tag: { displayName: name },
      })));

      const breakdown = await service.genreBreakdown("user-2", null);

      expect(breakdown.map((genre) => genre.name)).toEqual([...names].reverse().slice(0, 5));
    });

    it("returns empty rankings without querying tags when the period has no activity", async () => {
      await expect(service.genreBreakdown("user-2", null)).resolves.toEqual([]);
      expect(tagFindMany).not.toHaveBeenCalled();
    });
  });

  describe("resolvePreviousDateRange", () => {
    const now = new Date(2026, 7, 19, 12, 30);
    const cases: Array<{ slug: StatsPeriodSlug; from: Date; to: Date }> = [
      { slug: "this-week", from: new Date(2026, 7, 10), to: new Date(2026, 7, 12, 23, 59, 59, 999) },
      { slug: "last-week", from: new Date(2026, 7, 3), to: new Date(2026, 7, 9, 23, 59, 59, 999) },
      { slug: "last-30-days", from: new Date(2026, 5, 21), to: new Date(2026, 6, 20, 23, 59, 59, 999) },
      { slug: "last-3-months", from: new Date(2026, 1, 19), to: new Date(2026, 4, 18, 23, 59, 59, 999) },
      { slug: "this-year", from: new Date(2025, 0, 1), to: new Date(2025, 7, 19, 23, 59, 59, 999) },
      { slug: "last-year", from: new Date(2024, 0, 1), to: new Date(2024, 11, 31, 23, 59, 59, 999) },
    ];

    it.each(cases)("resolves the period before $slug without overlapping it", ({ slug, from, to }) => {
      expect(service.resolvePreviousDateRange(slug, service.resolveDateRange(slug, now))).toEqual({ from, to });
    });

    it("has no previous period for all time", () => {
      expect(service.resolvePreviousDateRange("all-time", null)).toBeNull();
    });
  });

  describe("formatRangeLabel", () => {
    it("formats bounded ranges as readable labels", () => {
      const label = service.formatRangeLabel({
        from: new Date(2026, 7, 17, 0, 0, 0, 0),
        to: new Date(2026, 7, 23, 23, 59, 59, 999),
      });

      expect(label).toBe("17 Aug 2026 - 23 Aug 2026");
    });

    it("returns an intentional label for all-time", () => {
      expect(service.formatRangeLabel(null)).toBe("All time");
    });
  });

  describe("averageSessionDurationByType", () => {
    it("calculates average session minutes by media type", async () => {
      findByUser.mockResolvedValue([
        createActivityEntry("movie-1", MediaType.MOVIE, { loggedAt: new Date(2026, 7, 18), duration: 90 }),
        createActivityEntry("movie-2", MediaType.MOVIE, { loggedAt: new Date(2026, 7, 19), duration: 30 }),
        createActivityEntry("game", MediaType.GAME, { loggedAt: new Date(2026, 7, 19), duration: 45 }),
      ]);

      const averages = await service.averageSessionDurationByType("user-1", null);

      expect(averages).toEqual([
        { type: MediaType.MOVIE, sessionCount: 2, totalMinutes: 120, averageMinutes: 60 },
        { type: MediaType.GAME, sessionCount: 1, totalMinutes: 45, averageMinutes: 45 },
      ]);
    });
  });

  describe("thisWeekPriorYearsInsight", () => {
    it("returns null when no prior-year equivalent-week activity exists", async () => {
      findByUser.mockResolvedValue([
        createActivityEntry("current", MediaType.MOVIE, { loggedAt: new Date(2026, 7, 18), duration: 30 }),
      ]);

      await expect(
        service.thisWeekPriorYearsInsight("user-1", new Date(2026, 7, 19, 12, 0)),
      ).resolves.toBeNull();
    });

    it("returns aggregated prior-year week data with a stable throwback entry", async () => {
      findByUser.mockResolvedValue([
        createActivityEntry("yr-2025-a", MediaType.GAME, { loggedAt: new Date(2025, 7, 11), duration: 70, mediaItemId: "game-2025" }),
        createActivityEntry("yr-2024-a", MediaType.MOVIE, { loggedAt: new Date(2024, 7, 12), duration: 80, mediaItemId: "movie-2024" }),
        createActivityEntry("yr-2024-b", MediaType.MOVIE, { loggedAt: new Date(2024, 7, 13), duration: 40, mediaItemId: "movie-2024" }),
      ]);

      const first = await service.thisWeekPriorYearsInsight("user-1", new Date(2026, 7, 19, 12, 0));
      const second = await service.thisWeekPriorYearsInsight("user-1", new Date(2026, 7, 21, 9, 0));

      expect(first).not.toBeNull();
      expect(second).not.toBeNull();
      expect(first?.priorYearsCount).toBe(2);
      expect(first?.aggregateTotalMinutes).toBe(190);
      expect(first?.aggregateEntryCount).toBe(3);
      expect(first?.previousYear.year).toBe(2025);
      expect(first?.previousYear.totalMinutes).toBe(70);
      expect(first?.daysCovered).toBe(3);
      expect(second?.throwbackItem.loggedAt).toEqual(first?.throwbackItem.loggedAt);
    });

    it("falls back to full-week matching when current n-day window has no prior-year activity", async () => {
      findByUser.mockResolvedValue([
        createActivityEntry("yr-2025-late-week", MediaType.GAME, { loggedAt: new Date(2025, 7, 15), duration: 50, mediaItemId: "game-2025" }),
      ]);

      const insight = await service.thisWeekPriorYearsInsight("user-1", new Date(2026, 7, 18, 12, 0));

      expect(insight).not.toBeNull();
      expect(insight?.daysCovered).toBe(7);
      expect(insight?.aggregateTotalMinutes).toBe(50);
      expect(insight?.priorYearsCount).toBe(1);
    });
  });

  describe("thisWeekAcrossYears", () => {
    it("builds year slices for each represented activity year", async () => {
      findByUser.mockResolvedValue([
        createActivityEntry("y2026", MediaType.MOVIE, { loggedAt: new Date(2026, 7, 18), duration: 60, mediaItemId: "y2026" }),
        createActivityEntry("y2025", MediaType.GAME, { loggedAt: new Date(2025, 0, 10), duration: 20, mediaItemId: "y2025" }),
        createActivityEntry("y2024", MediaType.TV_SHOW, { loggedAt: new Date(2024, 7, 14), duration: 45, mediaItemId: "y2024" }),
      ]);

      const result = await service.thisWeekAcrossYears("user-1", new Date(2026, 7, 19, 12, 0));

      expect(result.years.map((item) => item.year)).toEqual([2026, 2025, 2024]);
      expect(result.years.find((item) => item.year === 2025)).toMatchObject({
        entryCount: 0,
        totalMinutes: 0,
      });
      expect(result.years.find((item) => item.year === 2024)).toMatchObject({
        entryCount: 1,
        totalMinutes: 45,
      });
    });
  });

  describe("activityChart", () => {
    const range = (from: Date, to: Date): DateRange => ({ from, to });

    it("buckets weekly periods by day", async () => {
      findByUser.mockResolvedValue([
        createActivityEntry("monday", MediaType.MOVIE, { loggedAt: new Date(2026, 7, 17), duration: 30 }),
        createActivityEntry("sunday", MediaType.GAME, { loggedAt: new Date(2026, 7, 23), duration: 60 }),
      ]);

      const chart = await service.activityChart("user-1", "this-week", range(new Date(2026, 7, 17), new Date(2026, 7, 23)));

      expect(chart.labels).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
      expect(chart.values).toEqual([30, 0, 0, 0, 0, 0, 60]);
      expect(chart.series.find((item) => item.key === "movie")?.values).toEqual([30, 0, 0, 0, 0, 0, 0]);
      expect(chart.series.find((item) => item.key === "game")?.values).toEqual([0, 0, 0, 0, 0, 0, 60]);
    });

    it("buckets multi-month periods by week", async () => {
      findByUser.mockResolvedValue([
        createActivityEntry("week-1", MediaType.MOVIE, { loggedAt: new Date(2026, 4, 20), duration: 20 }),
        createActivityEntry("week-2", MediaType.GAME, { loggedAt: new Date(2026, 4, 27), duration: 40 }),
      ]);

      const chart = await service.activityChart("user-1", "last-3-months", range(new Date(2026, 4, 19), new Date(2026, 5, 1)));

      expect(chart.labels).toEqual(["5/18", "5/25", "6/1"]);
      expect(chart.values).toEqual([20, 40, 0]);
      expect(chart.series.find((item) => item.key === "movie")?.values).toEqual([20, 0, 0]);
      expect(chart.series.find((item) => item.key === "game")?.values).toEqual([0, 40, 0]);
    });

    it("buckets yearly periods by month", async () => {
      findByUser.mockResolvedValue([
        createActivityEntry("jan", MediaType.MOVIE, { loggedAt: new Date(2026, 0, 5), duration: 20 }),
        createActivityEntry("aug", MediaType.GAME, { loggedAt: new Date(2026, 7, 19), duration: 40 }),
      ]);

      const chart = await service.activityChart("user-1", "this-year", range(new Date(2026, 0, 1), new Date(2026, 11, 31)));

      expect(chart.labels).toHaveLength(12);
      expect(chart.values[0]).toBe(20);
      expect(chart.values[7]).toBe(40);
      expect(chart.series.find((item) => item.key === "movie")?.values[0]).toBe(20);
      expect(chart.series.find((item) => item.key === "game")?.values[7]).toBe(40);
    });

    it("omits media type series with zero total time", async () => {
      findByUser.mockResolvedValue([
        createActivityEntry("movie", MediaType.MOVIE, { loggedAt: new Date(2026, 0, 5), duration: 20 }),
      ]);

      const chart = await service.activityChart(
        "user-1",
        "this-year",
        range(new Date(2026, 0, 1), new Date(2026, 11, 31)),
      );

      expect(chart.series.map((item) => item.key)).toEqual(["movie"]);
    });

    it("buckets all-time activity by year", async () => {
      jest.useFakeTimers().setSystemTime(new Date(2026, 7, 19));
      findByUser.mockResolvedValue([
        createActivityEntry("old", MediaType.MOVIE, { loggedAt: new Date(2024, 1, 1), duration: 20 }),
        createActivityEntry("new", MediaType.GAME, { loggedAt: new Date(2026, 7, 19), duration: 40 }),
      ]);

      const chart = await service.activityChart("user-1", "all-time", null);

      expect(chart.labels).toEqual(["2024", "2025", "2026"]);
      expect(chart.values).toEqual([20, 0, 40]);
      expect(chart.series.find((item) => item.key === "movie")?.values).toEqual([20, 0, 0]);
      expect(chart.series.find((item) => item.key === "game")?.values).toEqual([0, 0, 40]);
      jest.useRealTimers();
    });
  });
});
