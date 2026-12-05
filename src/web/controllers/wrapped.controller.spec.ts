import type { Response } from "express";
import type { AppCacheService } from "../../infrastructure/cache/app-cache.service";
import type { AuthenticatedUser } from "../../modules/auth/authenticated-user.interface";
import type { WrappedService } from "../../modules/stats/wrapped.service";
import { WrappedController } from "./wrapped.controller";

const user: AuthenticatedUser = { userId: "user-2", username: "tester", isAdmin: false };

const summary = {
  year: 2025,
  range: { from: new Date(2025, 0, 1), to: new Date(2025, 11, 31, 23, 59, 59, 999) },
  isYearToDate: false,
  totals: { minutes: 600, sessions: 4, activeDays: 3, distinctItems: 2 },
  mix: [{ key: "game", label: "Games", color: "#22C55E", minutes: 600, sessions: 4 }],
  rhythm: {
    longestStreak: null,
    busiestDay: null,
    busiestMonth: null,
    favouriteWeekday: null,
    monthlyMinutes: Array.from({ length: 12 }, () => 0),
  },
  firsts: { firstEntry: null, newCount: 0, returningCount: 0, topNewDiscovery: null },
  topItems: [],
  highlights: { tv: null, movies: null, games: null, boardGames: null, music: null },
  genres: [],
  comparison: null,
  persona: { key: "controller-champion", title: "The Controller Champion", tagline: "", accent: "game", icon: "gamepad-2" },
  tastes: [],
  subgenres: [],
  genreOfYear: null,
};

describe("WrappedController", () => {
  let availableYears: jest.Mock;
  let yearOverviews: jest.Mock;
  let buildWrapped: jest.Mock;
  let cacheGet: jest.Mock;
  let cacheSet: jest.Mock;
  let controller: WrappedController;
  let response: { redirect: jest.Mock; render: jest.Mock };

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 10, 20, 12));
    availableYears = jest.fn().mockResolvedValue([2025, 2024]);
    yearOverviews = jest.fn().mockResolvedValue([]);
    buildWrapped = jest.fn().mockResolvedValue(summary);
    cacheGet = jest.fn().mockResolvedValue(null);
    cacheSet = jest.fn();
    controller = new WrappedController(
      { availableYears, yearOverviews, buildWrapped } as unknown as WrappedService,
      { get: cacheGet, set: cacheSet } as unknown as AppCacheService,
    );
    response = { redirect: jest.fn(), render: jest.fn() };
  });

  afterEach(() => jest.useRealTimers());

  it("renders a themed card per available year and caches the index per user", async () => {
    yearOverviews.mockResolvedValue([
      { year: 2025, isYearToDate: false, minutes: 600, sessions: 4, topSeries: "game" },
      { year: 2024, isYearToDate: false, minutes: 90, sessions: 1, topSeries: null },
    ]);

    await controller.index(user, response as unknown as Response);

    expect(yearOverviews).toHaveBeenCalledWith("user-2");
    expect(response.render).toHaveBeenCalledWith("wrapped-index", expect.objectContaining({
      title: "Your Wraps",
      hasCards: true,
      cards: [
        expect.objectContaining({ year: 2025, url: "/wrapped/2025", duration: "10h", sessions: "4 sessions", topLabel: "Games" }),
        expect.objectContaining({ year: 2024, sessions: "1 session", topLabel: null }),
      ],
    }));
    expect(cacheSet).toHaveBeenCalledWith("wrapped:user-2:index", expect.objectContaining({ hasCards: true }), 900, "user-2");
  });

  it("renders an empty Wraps index", async () => {
    await controller.index(user, response as unknown as Response);

    expect(response.render).toHaveBeenCalledWith("wrapped-index", expect.objectContaining({ hasCards: false, cards: [] }));
  });

  it.each(["abc", "20x5", "99999", "2027"])("redirects invalid or future year %s before any lookup", async (year) => {
    await controller.wrapped(year, user, response as unknown as Response);

    expect(response.redirect).toHaveBeenCalledWith("/wrapped");
    expect(cacheGet).not.toHaveBeenCalled();
    expect(buildWrapped).not.toHaveBeenCalled();
  });

  it("keeps the current year locked until December", async () => {
    await controller.wrapped("2026", user, response as unknown as Response);

    expect(response.redirect).toHaveBeenCalledWith("/wrapped");
    expect(buildWrapped).not.toHaveBeenCalled();
  });

  it("redirects years without activity", async () => {
    await controller.wrapped("2019", user, response as unknown as Response);

    expect(response.redirect).toHaveBeenCalledWith("/wrapped");
    expect(buildWrapped).not.toHaveBeenCalled();
  });

  it("renders and caches a past year for a day under a user-scoped key", async () => {
    await controller.wrapped("2025", user, response as unknown as Response);

    expect(buildWrapped).toHaveBeenCalledWith("user-2", 2025, new Date(2026, 10, 20, 12));
    expect(response.render).toHaveBeenCalledWith(
      "wrapped",
      expect.objectContaining({ title: "2025 Wrapped", year: 2025, theme: expect.any(Object) }),
    );
    expect(cacheSet).toHaveBeenCalledWith("wrapped:user-2:2025", expect.objectContaining({ year: 2025 }), 86_400, "user-2");
  });

  it("caches the live current-year Wrapped for 15 minutes in December", async () => {
    jest.setSystemTime(new Date(2026, 11, 5, 12));
    availableYears.mockResolvedValue([2026, 2025]);
    buildWrapped.mockResolvedValue({ ...summary, year: 2026, isYearToDate: true });

    await controller.wrapped("2026", user, response as unknown as Response);

    expect(cacheSet).toHaveBeenCalledWith("wrapped:user-2:2026", expect.anything(), 900, "user-2");
  });

  it("renders a cache hit without rebuilding", async () => {
    cacheGet.mockResolvedValue({ year: 2025 });

    await controller.wrapped("2025", user, response as unknown as Response);

    expect(cacheGet).toHaveBeenCalledWith("wrapped:user-2:2025");
    expect(response.render).toHaveBeenCalledWith("wrapped", { title: "2025 Wrapped", year: 2025 });
    expect(buildWrapped).not.toHaveBeenCalled();
  });
});
