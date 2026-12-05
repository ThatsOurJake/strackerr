import { Controller, Get, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { AppCacheService } from "../../infrastructure/cache/app-cache.service";
import { CacheKeys } from "../../infrastructure/cache/cache-keys";
import { ActivityService } from "../../modules/activity/activity.service";
import type { AuthenticatedUser } from "../../modules/auth/authenticated-user.interface";
import { CurrentUser } from "../../modules/auth/decorators/current-user.decorator";
import { JwtAuthGuard } from "../../modules/auth/guards/jwt-auth.guard";
import { WrappedService } from "../../modules/stats/wrapped.service";
import {
  formatDuration,
  mediaTypeDetails,
  toDayViewModels,
} from "../activity-view-model";
import { buildWrappedTheme, type WrappedTheme } from "../wrapped-view-model";

@Controller()
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(
    private readonly activityService: ActivityService,
    private readonly cacheService: AppCacheService,
    private readonly wrappedService: WrappedService,
  ) { }

  @Get()
  async dashboard(
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ) {
    const wrappedInvite = await this.wrappedInvite(user.userId);
    const cacheKey = CacheKeys.dashboard(user.userId);
    const cached =
      await this.cacheService.get<Record<string, unknown>>(cacheKey);
    if (cached) {
      return response.render("dashboard", { title: "Dashboard", ...cached, wrappedInvite });
    }

    const dateFrom = new Date();
    dateFrom.setDate(dateFrom.getDate() - 6);
    dateFrom.setHours(0, 0, 0, 0);
    const entries = await this.activityService.findByUser(user.userId, { dateFrom });
    const totals = new Map<string, number>();
    for (const entry of entries) {
      totals.set(
        entry.mediaItem.type,
        (totals.get(entry.mediaItem.type) ?? 0) + (entry.duration ?? 0),
      );
    }
    const model = {
      days: toDayViewModels(this.activityService.groupByDay(entries)),
      sessionCount: entries.length,
      stats: [...totals.entries()].map(([type, minutes]) => ({
        ...mediaTypeDetails(type as Parameters<typeof mediaTypeDetails>[0]),
        duration: formatDuration(minutes),
      })),
      hasActivity: entries.length > 0,
    };
    await this.cacheService.set(cacheKey, model, 300, user.userId);
    return response.render("dashboard", { title: "Dashboard", ...model, wrappedInvite });
  }

  // Resolved per request (outside the dashboard cache) so the invite appears and disappears with December.
  private async wrappedInvite(userId: string): Promise<{ year: number; url: string; theme: WrappedTheme } | null> {
    const now = new Date();
    if (!WrappedService.isWrappedSeason(now)) {
      return null;
    }
    const year = now.getFullYear();
    const hasActivity = await this.wrappedService.hasActivityInYear(userId, year, now);
    return hasActivity ? { year, url: `/wrapped/${year}`, theme: buildWrappedTheme(year) } : null;
  }
}
