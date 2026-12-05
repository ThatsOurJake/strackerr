import { Controller, Get, Query, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { AppCacheService } from "../../infrastructure/cache/app-cache.service";
import { CacheKeys } from "../../infrastructure/cache/cache-keys";
import type { AuthenticatedUser } from "../../modules/auth/authenticated-user.interface";
import { CurrentUser } from "../../modules/auth/decorators/current-user.decorator";
import { JwtAuthGuard } from "../../modules/auth/guards/jwt-auth.guard";
import { genreIcon } from "../../modules/stats/genre-vocabulary";
import {
  STATS_GENRE_TYPES,
  STATS_PERIODS,
  type StatsPeriodSlug,
  StatsService,
} from "../../modules/stats/stats.service";
import { TvRewatchService } from "../../modules/stats/tv-rewatch.service";
import type { GenreWithTypeSplit } from "../../modules/stats/wrapped.calculations";
import { formatDuration, mediaTypeDetails, toEntryViewModel } from "../activity-view-model";
import { buildWeeklyNostalgiaCard, buildYearTypeBreakdownRows } from "./stats.controller.helpers";

const DEFAULT_STATS_PERIOD = "this-week";

const GENRE_COMPARISON_LABELS: Record<StatsPeriodSlug, string | null> = {
  "this-week": "the same point last week",
  "last-week": "the week before",
  "last-30-days": "the previous 30 days",
  "last-3-months": "the previous 3 months",
  "last-6-months": "the previous 6 months",
  "this-year": "the same point last year",
  "last-year": "the year before",
  "all-time": null,
};

const genreChange = (minutes: number, previousMinutes: number | null, comparisonLabel: string | null) => {
  if (previousMinutes === null || comparisonLabel === null) {
    return null;
  }
  if (previousMinutes === 0) {
    return { direction: "new", icon: "sparkles", label: "New", srLabel: `New compared with ${comparisonLabel}` };
  }
  const difference = minutes - previousMinutes;
  if (difference === 0) {
    return { direction: "same", icon: "minus", label: "Same", srLabel: `Same as ${comparisonLabel}` };
  }
  const amount = formatDuration(Math.abs(difference));
  return difference > 0
    ? { direction: "up", icon: "trending-up", label: amount, srLabel: `${amount} more than ${comparisonLabel}` }
    : { direction: "down", icon: "trending-down", label: amount, srLabel: `${amount} less than ${comparisonLabel}` };
};

const buildGenreRows = (genres: GenreWithTypeSplit[], comparisonLabel: string | null) => {
  const maxMinutes = Math.max(0, ...genres.map((genre) => genre.minutes));
  return genres.map((genre) => {
    const splits = STATS_GENRE_TYPES.flatMap((type) => genre.byType.filter((split) => split.type === type));
    return {
      name: genre.name,
      icon: genreIcon(genre.name),
      duration: formatDuration(genre.minutes),
      itemCountLabel: `${genre.items} ${genre.items === 1 ? "item" : "items"}`,
      segments: splits.map((split) => ({
        ...mediaTypeDetails(split.type),
        duration: formatDuration(split.minutes),
        widthPercent: maxMinutes > 0 ? Number(((split.minutes / maxMinutes) * 100).toFixed(2)) : 0,
      })),
      typeSummary: splits
        .map((split) => `${mediaTypeDetails(split.type).label} ${formatDuration(split.minutes)}`)
        .join(", "),
      change: genreChange(genre.minutes, genre.previousMinutes, comparisonLabel),
    };
  });
};

@Controller("stats")
@UseGuards(JwtAuthGuard)
export class StatsController {
  constructor(
    private readonly statsService: StatsService,
    private readonly cacheService: AppCacheService,
    private readonly tvRewatchService: TvRewatchService,
  ) { }

  @Get()
  async stats(
    @Query("period") requestedPeriod: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ) {
    const period = requestedPeriod ?? DEFAULT_STATS_PERIOD;
    if (!this.statsService.isValidPeriod(period)) {
      return response.redirect(`/stats?period=${DEFAULT_STATS_PERIOD}`);
    }

    const cacheKey = CacheKeys.stats(user.userId, period);
    const cached = await this.cacheService.get<Record<string, unknown>>(cacheKey);
    if (cached && Array.isArray(cached.genreLegend)) {
      return response.render("stats", { title: "Stats", ...cached });
    }

    const range = this.statsService.resolveDateRange(period);
    const [totals, chart, topItems, averageDurations, weeklyNostalgiaInsight, tvRewatches, genres] = await Promise.all([
      this.statsService.totalTimeByType(user.userId, range),
      this.statsService.activityChart(user.userId, period, range),
      this.statsService.topItems(user.userId, range),
      this.statsService.averageSessionDurationByType(user.userId, range),
      period === "this-week"
        ? this.statsService.thisWeekPriorYearsInsight(user.userId)
        : Promise.resolve(null),
      this.tvRewatchService.findRewatches(user.userId, range),
      this.statsService.genreBreakdown(
        user.userId,
        range,
        this.statsService.resolvePreviousDateRange(period, range),
      ),
    ]);
    const timeByType = Object.entries(totals).map(([type, minutes]) => ({
      ...mediaTypeDetails(type as Parameters<typeof mediaTypeDetails>[0]),
      duration: formatDuration(minutes ?? 0),
      minutes: minutes ?? 0,
    }));
    const chartInHours = {
      labels: chart.labels,
      values: chart.values.map((minutes) =>
        Number((minutes / 60).toFixed(1)),
      ),
      series: chart.series.map((item) => ({
        ...item,
        values: item.values.map((minutes) => Number((minutes / 60).toFixed(1))),
      })),
    };
    const averageSessionDurationByType = averageDurations.map((item) => ({
      ...mediaTypeDetails(item.type),
      value: formatDuration(item.averageMinutes),
      subtitle: `${item.sessionCount} sessions`,
    }));
    const weeklyNostalgia = buildWeeklyNostalgiaCard(weeklyNostalgiaInsight);
    const genreRows = buildGenreRows(genres, GENRE_COMPARISON_LABELS[period]);
    const genreLegend = STATS_GENRE_TYPES
      .filter((type) => genres.some((genre) => genre.byType.some((split) => split.type === type)))
      .map((type) => mediaTypeDetails(type));
    const model = {
      periods: STATS_PERIODS.map((item) => ({
        ...item, active: item.slug === period, url: `/stats?period=${item.slug}`,
      })),
      period,
      periodRangeLabel: this.statsService.formatRangeLabel(range),
      timeByType,
      averageSessionDurationByType,
      weeklyNostalgia,
      genreRows,
      genreLegend,
      genreComparisonLabel: GENRE_COMPARISON_LABELS[period],
      tvRewatches: tvRewatches.map((show) => ({ ...show, detailUrl: `/items/${show.id}` })),
      chartJson: JSON.stringify(chartInHours),
      topItems: topItems.map((item) => ({
        ...toEntryViewModel({
          id: "stats",
          userId: user.userId,
          mediaItemId: item.mediaItem.id,
          loggedAt: new Date(),
          duration: item.totalMinutes,
          description: null,
          platform: null,
          playerCount: null,
          won: null,
          excludeFromStats: false,
          source: "MANUAL",
          createdAt: new Date(),
          mediaItem: item.mediaItem,
        }),
        duration: formatDuration(item.totalMinutes),
      })),
      hasActivity: timeByType.length > 0,
    };
    await this.cacheService.set(cacheKey, model, 900, user.userId);
    return response.render("stats", { title: "Stats", ...model });
  }

  @Get("this-time-past-years")
  async thisTimePastYears(
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ) {
    const deepDive = await this.statsService.thisWeekAcrossYears(user.userId);
    const weekKey = deepDive.currentWeekRange.from.toISOString().slice(0, 10);
    const cacheKey = CacheKeys.statsPastYears(user.userId, weekKey);
    const cached = await this.cacheService.get<Record<string, unknown>>(cacheKey);
    if (cached) {
      return response.render("stats-past-years", { title: "This time past years", ...cached });
    }

    const years = deepDive.years.map((year) => ({
      year: year.year,
      dateRangeLabel: this.statsService.formatRangeLabel(year.range),
      totalDuration: formatDuration(year.totalMinutes),
      entryCount: year.entryCount,
      hasActivity: year.entryCount > 0,
      typeBreakdownRows: buildYearTypeBreakdownRows(year.typeBreakdown, year.totalMinutes),
      topItems: year.topItems.map((item) => ({
        ...toEntryViewModel({
          id: "stats-nostalgia",
          userId: user.userId,
          mediaItemId: item.mediaItem.id,
          loggedAt: new Date(),
          duration: item.totalMinutes,
          description: null,
          platform: null,
          playerCount: null,
          won: null,
          excludeFromStats: false,
          source: "MANUAL",
          createdAt: new Date(),
          mediaItem: item.mediaItem,
        }),
        duration: formatDuration(item.totalMinutes),
      })),
    }));

    const model = {
      currentWeekLabel: this.statsService.formatRangeLabel(deepDive.currentWeekRange),
      years,
      hasYears: years.length > 0,
      hasAnyActivity: years.some((year) => year.hasActivity),
    };

    await this.cacheService.set(cacheKey, model, 900, user.userId);
    return response.render("stats-past-years", { title: "This time past years", ...model });
  }
}
