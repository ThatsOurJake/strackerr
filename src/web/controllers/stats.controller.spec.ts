import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Response } from "express";
import hbs from "hbs";
import type { AppCacheService } from "../../infrastructure/cache/app-cache.service";
import type { AuthenticatedUser } from "../../modules/auth/authenticated-user.interface";
import type { StatsService } from "../../modules/stats/stats.service";
import type { TvRewatchService } from "../../modules/stats/tv-rewatch.service";
import { StatsController } from "./stats.controller";

const user: AuthenticatedUser = { userId: "user-2", username: "tester", isAdmin: false };

const renderStats = (model: unknown): string => {
  const handlebars = hbs.create();
  handlebars.registerHelper("eq", (left: unknown, right: unknown) => left === right);
  handlebars.registerPartial("empty_stats", "");
  return handlebars.handlebars.compile(
    readFileSync(join(__dirname, "../../../views/pages/stats.hbs"), "utf8"),
  )(model);
};

describe("StatsController", () => {
  let statsService: {
    isValidPeriod: jest.Mock;
    resolveDateRange: jest.Mock;
    totalTimeByType: jest.Mock;
    activityChart: jest.Mock;
    topItems: jest.Mock;
    averageSessionDurationByType: jest.Mock;
    genreBreakdown: jest.Mock;
    resolvePreviousDateRange: jest.Mock;
    thisWeekPriorYearsInsight: jest.Mock;
    thisWeekAcrossYears: jest.Mock;
    formatRangeLabel: jest.Mock;
  };
  let cacheGet: jest.Mock;
  let cacheSet: jest.Mock;
  let findRewatches: jest.Mock;
  let controller: StatsController;
  let response: { redirect: jest.Mock; render: jest.Mock };

  beforeEach(() => {
    statsService = {
      isValidPeriod: jest.fn(),
      resolveDateRange: jest.fn(),
      totalTimeByType: jest.fn(),
      activityChart: jest.fn(),
      topItems: jest.fn(),
      averageSessionDurationByType: jest.fn(),
      genreBreakdown: jest.fn().mockResolvedValue([]),
      resolvePreviousDateRange: jest.fn().mockReturnValue(null),
      thisWeekPriorYearsInsight: jest.fn(),
      thisWeekAcrossYears: jest.fn(),
      formatRangeLabel: jest.fn().mockReturnValue("17 Aug 2026 - 23 Aug 2026"),
    };
    cacheGet = jest.fn();
    cacheSet = jest.fn();
    findRewatches = jest.fn().mockResolvedValue([]);
    controller = new StatsController(
      statsService as unknown as StatsService,
      { get: cacheGet, set: cacheSet } as unknown as AppCacheService,
      { findRewatches } as unknown as TvRewatchService,
    );
    response = { redirect: jest.fn(), render: jest.fn() };
  });

  it("redirects an invalid period to this week before cache or data access", async () => {
    statsService.isValidPeriod.mockReturnValue(false);

    await controller.stats("invalid", user, response as unknown as Response);

    expect(response.redirect).toHaveBeenCalledWith("/stats?period=this-week");
    expect(cacheGet).not.toHaveBeenCalled();
    expect(statsService.resolveDateRange).not.toHaveBeenCalled();
  });

  it("defaults to this week and scopes all aggregations and cache entries to the user", async () => {
    const range = { from: new Date(2026, 7, 24), to: new Date(2026, 7, 24, 23, 59, 59, 999) };
    statsService.isValidPeriod.mockReturnValue(true);
    statsService.resolveDateRange.mockReturnValue(range);
    statsService.totalTimeByType.mockResolvedValue({ MOVIE: 60 });
    statsService.activityChart.mockResolvedValue({
      labels: ["Mon", "Tue"],
      values: [60, 200],
      series: [
        { key: "movie", label: "Movie", color: "#F59E0B", values: [60, 0] },
        { key: "tv", label: "TV", color: "#3B82F6", values: [0, 0] },
        { key: "game", label: "Game", color: "#22C55E", values: [0, 200] },
        { key: "boardgame", label: "Board game", color: "#F97316", values: [0, 0] },
        { key: "music", label: "Music", color: "#EC4899", values: [0, 0] },
      ],
    });
    statsService.topItems.mockResolvedValue([]);
    statsService.averageSessionDurationByType.mockResolvedValue([
      { type: "MOVIE", sessionCount: 1, totalMinutes: 60, averageMinutes: 60 },
    ]);
    statsService.thisWeekPriorYearsInsight.mockResolvedValue({
      range: { from: new Date(2026, 7, 17), to: new Date(2026, 7, 23) },
      priorYearsCount: 2,
      daysCovered: 3,
      aggregateTotalMinutes: 160,
      aggregateEntryCount: 3,
      typeBreakdown: [{ key: "movie", label: "Movie", color: "#F59E0B", minutes: 60 }],
      previousYear: {
        year: 2025,
        totalMinutes: 60,
        entryCount: 1,
        typeBreakdown: [{ key: "movie", label: "Movie", color: "#F59E0B", minutes: 60 }],
      },
      throwbackItem: {
        mediaItem: {
          id: "movie-1",
          type: "MOVIE",
          title: "The Matrix",
          imageUrl: null,
          parent: null,
        },
        durationMinutes: 60,
        loggedAt: new Date(2025, 7, 12),
        year: 2025,
      },
    });
    cacheGet.mockResolvedValue(null);
    findRewatches.mockResolvedValue([{ id: "show-1", title: "The Show", count: 2 }]);

    await controller.stats(undefined, user, response as unknown as Response);

    expect(cacheGet).toHaveBeenCalledWith("stats:user-2:this-week");
    expect(statsService.totalTimeByType).toHaveBeenCalledWith("user-2", range);
    expect(statsService.activityChart).toHaveBeenCalledWith("user-2", "this-week", range);
    expect(statsService.topItems).toHaveBeenCalledWith("user-2", range);
    expect(findRewatches).toHaveBeenCalledWith("user-2", range);
    expect(statsService.averageSessionDurationByType).toHaveBeenCalledWith("user-2", range);
    expect(statsService.resolvePreviousDateRange).toHaveBeenCalledWith("this-week", range);
    expect(statsService.genreBreakdown).toHaveBeenCalledWith("user-2", range, null);
    expect(statsService.thisWeekPriorYearsInsight).toHaveBeenCalledWith("user-2");
    expect(response.render).toHaveBeenCalledWith(
      "stats",
      expect.objectContaining({
        periodRangeLabel: "17 Aug 2026 - 23 Aug 2026",
        tvRewatches: [{ id: "show-1", title: "The Show", count: 2, detailUrl: "/items/show-1" }],
        chartJson: JSON.stringify({
          labels: ["Mon", "Tue"],
          values: [1, 3.3],
          series: [
            { key: "movie", label: "Movie", color: "#F59E0B", values: [1, 0] },
            { key: "tv", label: "TV", color: "#3B82F6", values: [0, 0] },
            { key: "game", label: "Game", color: "#22C55E", values: [0, 3.3] },
            { key: "boardgame", label: "Board game", color: "#F97316", values: [0, 0] },
            { key: "music", label: "Music", color: "#EC4899", values: [0, 0] },
          ],
        }),
        averageSessionDurationByType: expect.any(Array),
        weeklyNostalgia: expect.objectContaining({
          hasData: true,
        }),
      }),
    );
    expect(cacheSet).toHaveBeenCalledWith(
      "stats:user-2:this-week",
      expect.objectContaining({ period: "this-week", hasActivity: true }),
      900,
      "user-2",
    );
  });

  it("does not compute weekly nostalgia insight for non-weekly periods", async () => {
    const range = { from: new Date(2026, 7, 1), to: new Date(2026, 7, 31, 23, 59, 59, 999) };
    statsService.isValidPeriod.mockReturnValue(true);
    statsService.resolveDateRange.mockReturnValue(range);
    statsService.totalTimeByType.mockResolvedValue({ MOVIE: 120 });
    statsService.activityChart.mockResolvedValue({ labels: [], values: [], series: [] });
    statsService.topItems.mockResolvedValue([]);
    statsService.averageSessionDurationByType.mockResolvedValue([]);
    cacheGet.mockResolvedValue(null);

    await controller.stats("last-30-days", user, response as unknown as Response);

    expect(statsService.thisWeekPriorYearsInsight).not.toHaveBeenCalled();
    expect(response.render).toHaveBeenCalledWith(
      "stats",
      expect.objectContaining({
        weeklyNostalgia: expect.objectContaining({ hasData: false }),
      }),
    );
  });

  it("renders a user-scoped cache hit without aggregating", async () => {
    statsService.isValidPeriod.mockReturnValue(true);
    cacheGet.mockResolvedValue({ period: "last-week", hasActivity: false, genreLegend: [], genreRows: [] });

    await controller.stats("last-week", user, response as unknown as Response);

    expect(response.render).toHaveBeenCalledWith("stats", {
      title: "Stats",
      period: "last-week",
      hasActivity: false,
      genreLegend: [],
      genreRows: [],
    });
    expect(statsService.totalTimeByType).not.toHaveBeenCalled();
    expect(statsService.genreBreakdown).not.toHaveBeenCalled();
  });

  it("refreshes legacy caches and renders top genres split by type with period changes", async () => {
    const range = { from: new Date(2026, 6, 21), to: new Date(2026, 7, 19, 23, 59, 59, 999) };
    const previousRange = { from: new Date(2026, 5, 21), to: new Date(2026, 6, 20, 23, 59, 59, 999) };
    statsService.isValidPeriod.mockReturnValue(true);
    statsService.resolveDateRange.mockReturnValue(range);
    statsService.resolvePreviousDateRange.mockReturnValue(previousRange);
    statsService.totalTimeByType.mockResolvedValue({ MOVIE: 120 });
    statsService.activityChart.mockResolvedValue({ labels: [], values: [], series: [] });
    statsService.topItems.mockResolvedValue([]);
    statsService.averageSessionDurationByType.mockResolvedValue([]);
    statsService.genreBreakdown.mockResolvedValue([
      {
        name: "Drama", minutes: 240, items: 3, previousMinutes: 60,
        byType: [{ type: "MOVIE", minutes: 60 }, { type: "TV_SHOW", minutes: 180 }],
      },
      { name: "Horror", minutes: 120, items: 1, previousMinutes: 180, byType: [{ type: "GAME", minutes: 120 }] },
      { name: "Comedy", minutes: 60, items: 1, previousMinutes: 60, byType: [{ type: "MOVIE", minutes: 60 }] },
      { name: "LGBTQ+", minutes: 60, items: 1, previousMinutes: 0, byType: [{ type: "TV_SHOW", minutes: 60 }] },
    ]);
    cacheGet.mockResolvedValue({ period: "last-30-days", hasActivity: true, genreType: "MOVIE", genreRows: [] });

    await controller.stats("last-30-days", user, response as unknown as Response);

    const model = response.render.mock.calls[0][1];
    expect(statsService.genreBreakdown).toHaveBeenCalledWith("user-2", range, previousRange);
    expect(model.genreRows[0]).toMatchObject({
      name: "Drama",
      duration: "4h",
      itemCountLabel: "3 items",
      typeSummary: "Movie 1h, TV show 3h",
      segments: [
        expect.objectContaining({ accent: "movie", widthPercent: 25 }),
        expect.objectContaining({ accent: "tv", widthPercent: 75 }),
      ],
      change: { direction: "up", srLabel: "3h more than the previous 30 days" },
    });
    expect(model.genreRows.map((row: { change: { direction: string } }) => row.change.direction))
      .toEqual(["up", "down", "same", "new"]);
    expect(model.genreLegend.map((type: { label: string }) => type.label)).toEqual(["Movie", "TV show", "Game"]);
    expect(model.periods[0].url).toBe("/stats?period=this-week");
    expect(cacheSet).toHaveBeenCalledWith(
      "stats:user-2:last-30-days",
      expect.objectContaining({ genreRows: model.genreRows }),
      900,
      "user-2",
    );
    const html = renderStats(model);
    expect(html).toContain("Top genres");
    expect(html).toContain("Changes compare with the previous 30 days.");
    expect(html).not.toContain("Genre media type");
    expect(html.match(/<li class="py-3">/g)).toHaveLength(4);
    expect(html).toContain('class="h-full bg-type-tv" style="width: 75%"');
    expect(html).toContain("1h less than the previous 30 days");
    expect(html).toContain("Genre times can overlap");
  });

  it("omits period changes for all time", async () => {
    statsService.isValidPeriod.mockReturnValue(true);
    statsService.resolveDateRange.mockReturnValue(null);
    statsService.totalTimeByType.mockResolvedValue({ MOVIE: 120 });
    statsService.activityChart.mockResolvedValue({ labels: [], values: [], series: [] });
    statsService.topItems.mockResolvedValue([]);
    statsService.averageSessionDurationByType.mockResolvedValue([]);
    statsService.genreBreakdown.mockResolvedValue([
      { name: "Drama", minutes: 60, items: 1, previousMinutes: null, byType: [{ type: "MOVIE", minutes: 60 }] },
    ]);
    cacheGet.mockResolvedValue(null);

    await controller.stats("all-time", user, response as unknown as Response);

    const model = response.render.mock.calls[0][1];
    expect(model.genreRows[0].change).toBeNull();
    const html = renderStats(model);
    expect(html).not.toContain("Changes compare with");
    expect(html).not.toContain("trending-");
  });

  it("shows clear genre empty states for activity without genre metadata", async () => {
    statsService.isValidPeriod.mockReturnValue(true);
    statsService.resolveDateRange.mockReturnValue(null);
    statsService.totalTimeByType.mockResolvedValue({ MOVIE: 120 });
    statsService.activityChart.mockResolvedValue({ labels: [], values: [], series: [] });
    statsService.topItems.mockResolvedValue([]);
    statsService.averageSessionDurationByType.mockResolvedValue([]);
    cacheGet.mockResolvedValue(null);

    await controller.stats("all-time", user, response as unknown as Response);

    const html = renderStats(response.render.mock.calls[0][1]);
    expect(html).toContain("No genre data in this period yet.");
    expect(html).not.toContain('class="group/genres"');
  });

  it("renders the past-years deep-dive view with user-scoped cache keying", async () => {
    const currentWeekRange = {
      from: new Date("2026-08-17T00:00:00.000Z"),
      to: new Date("2026-08-23T23:59:59.999Z"),
    };
    statsService.thisWeekAcrossYears.mockResolvedValue({
      currentWeekRange,
      years: [
        {
          year: 2026,
          range: currentWeekRange,
          totalMinutes: 90,
          entryCount: 2,
          topItems: [],
          typeBreakdown: [{ key: "movie", label: "Movie", color: "#F59E0B", minutes: 90 }],
        },
      ],
    });
    cacheGet.mockResolvedValue(null);

    await controller.thisTimePastYears(user, response as unknown as Response);

    expect(cacheGet).toHaveBeenCalledWith("stats:user-2:this-time-past-years:2026-08-17");
    expect(response.render).toHaveBeenCalledWith(
      "stats-past-years",
      expect.objectContaining({
        currentWeekLabel: "17 Aug 2026 - 23 Aug 2026",
        hasYears: true,
      }),
    );
    expect(cacheSet).toHaveBeenCalledWith(
      "stats:user-2:this-time-past-years:2026-08-17",
      expect.any(Object),
      900,
      "user-2",
    );
  });

  it("serves deep-dive view from cache when present", async () => {
    statsService.thisWeekAcrossYears.mockResolvedValue({
      currentWeekRange: {
        from: new Date("2026-08-17T00:00:00.000Z"),
        to: new Date("2026-08-23T23:59:59.999Z"),
      },
      years: [],
    });
    cacheGet.mockResolvedValue({ hasYears: false, years: [] });

    await controller.thisTimePastYears(user, response as unknown as Response);

    expect(response.render).toHaveBeenCalledWith("stats-past-years", {
      title: "This time past years",
      hasYears: false,
      years: [],
    });
    expect(cacheSet).not.toHaveBeenCalled();
  });
});
