import { MediaType } from "@prisma/client";
import type { Response } from "express";
import type { AppCacheService } from "../../infrastructure/cache/app-cache.service";
import type {
  ActivityService,
} from "../../modules/activity/activity.service";
import type { AuthenticatedUser } from "../../modules/auth/authenticated-user.interface";
import type { WrappedService } from "../../modules/stats/wrapped.service";
import { createActivityEntry } from "../../test-utils/activity-entry.factory";
import { DashboardController } from "./dashboard.controller";

const user: AuthenticatedUser = {
  userId: "user-2",
  username: "tester",
  isAdmin: false,
};

describe("DashboardController", () => {
  let findByUser: jest.Mock;
  let groupByDay: jest.Mock;
  let cacheGet: jest.Mock;
  let cacheSet: jest.Mock;
  let hasActivityInYear: jest.Mock;
  let controller: DashboardController;
  let response: { render: jest.Mock };

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 7, 24, 17, 5));
    findByUser = jest.fn();
    groupByDay = jest.fn();
    cacheGet = jest.fn();
    cacheSet = jest.fn();
    hasActivityInYear = jest.fn().mockResolvedValue(true);
    controller = new DashboardController(
      { findByUser, groupByDay } as unknown as ActivityService,
      { get: cacheGet, set: cacheSet } as unknown as AppCacheService,
      { hasActivityInYear } as unknown as WrappedService,
    );
    response = { render: jest.fn() };
  });

  afterEach(() => jest.useRealTimers());

  it("queries the authenticated user's last seven local calendar days and totals each type", async () => {
    const entries = [
      createActivityEntry("movie-1", MediaType.MOVIE, { duration: 90, userId: user.userId }),
      createActivityEntry("movie-2", MediaType.MOVIE, { duration: 30, userId: user.userId }),
      createActivityEntry("game", MediaType.GAME, { duration: 75, userId: user.userId }),
    ];
    cacheGet.mockResolvedValue(null);
    findByUser.mockResolvedValue(entries);
    groupByDay.mockReturnValue([]);

    await controller.dashboard(user, response as unknown as Response);

    expect(cacheGet).toHaveBeenCalledWith("dashboard:user-2");
    expect(findByUser).toHaveBeenCalledWith("user-2", {
      dateFrom: new Date(2026, 7, 18),
    });
    expect(response.render).toHaveBeenCalledWith(
      "dashboard",
      expect.objectContaining({
        sessionCount: 3,
        hasActivity: true,
        stats: expect.arrayContaining([
          expect.objectContaining({ label: "Movie", duration: "2h" }),
          expect.objectContaining({ label: "Game", duration: "1h 15m" }),
        ]),
      }),
    );
    expect(cacheSet).toHaveBeenCalledWith(
      "dashboard:user-2",
      expect.objectContaining({ sessionCount: 3 }),
      300,
      "user-2",
    );
  });

  it("renders a user-scoped cache hit without querying logs", async () => {
    cacheGet.mockResolvedValue({ hasActivity: false, days: [] });

    await controller.dashboard(user, response as unknown as Response);

    expect(response.render).toHaveBeenCalledWith("dashboard", {
      title: "Dashboard",
      hasActivity: false,
      days: [],
      wrappedInvite: null,
    });
    expect(findByUser).not.toHaveBeenCalled();
    expect(cacheSet).not.toHaveBeenCalled();
    expect(hasActivityInYear).not.toHaveBeenCalled();
  });

  describe("wrapped invite", () => {
    beforeEach(() => {
      cacheGet.mockResolvedValue({ hasActivity: false, days: [] });
    });

    it("invites the user to the current year's Wrapped in December, even on a cache hit", async () => {
      jest.setSystemTime(new Date(2026, 11, 1, 9));

      await controller.dashboard(user, response as unknown as Response);

      expect(hasActivityInYear).toHaveBeenCalledWith("user-2", 2026, new Date(2026, 11, 1, 9));
      expect(response.render).toHaveBeenCalledWith(
        "dashboard",
        expect.objectContaining({
          wrappedInvite: { year: 2026, url: "/wrapped/2026", theme: expect.objectContaining({ hero: expect.any(Object) }) },
        }),
      );
    });

    it("hides the invite in December when the user has no activity this year", async () => {
      jest.setSystemTime(new Date(2026, 11, 31, 23));
      hasActivityInYear.mockResolvedValue(false);

      await controller.dashboard(user, response as unknown as Response);

      expect(response.render).toHaveBeenCalledWith(
        "dashboard",
        expect.objectContaining({ wrappedInvite: null }),
      );
    });
  });
});
