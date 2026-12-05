import { Injectable } from "@nestjs/common";
import { TagLinkSource } from "@prisma/client";
import { PrismaService } from "../../infrastructure/database/prisma.service";
import { type ActivityEntryWithMedia, ActivityService } from "../activity/activity.service";
import type { DateRange } from "./stats.service";
import { TvRewatchService } from "./tv-rewatch.service";
import {
  buildPersonaInput,
  calculateFirsts,
  calculateGenreOfYear,
  calculateGenres,
  calculateSubgenres,
  calculateTypeTastes,
  calculateMix,
  calculateRhythm,
  calculateTotals,
  calculateTypeHighlights,
  calculateYearComparison,
  choosePersona,
  rankItems,
  rollUpItem,
  seriesKeyForType,
  WRAPPED_SERIES,
  WrappedFirsts,
  WrappedGenre,
  WrappedGenreOfYear,
  WrappedItemGenres,
  WrappedMixSlice,
  WrappedPersona,
  WrappedPersonaKey,
  WrappedRankedItem,
  WrappedRhythm,
  WrappedSeriesKey,
  WrappedTotals,
  WrappedTypeTaste,
  WrappedTypeHighlights,
  WrappedYearComparison,
} from "./wrapped.calculations";
import { resolveItemGenres } from "./genre-vocabulary";

export const WRAPPED_RELEASE_MONTH = 11;

export interface WrappedSummary {
  year: number;
  range: DateRange;
  isYearToDate: boolean;
  totals: WrappedTotals;
  mix: WrappedMixSlice[];
  rhythm: WrappedRhythm;
  firsts: WrappedFirsts;
  topItems: WrappedRankedItem[];
  highlights: WrappedTypeHighlights;
  genres: WrappedGenre[];
  subgenres: WrappedGenre[];
  genreOfYear: WrappedGenreOfYear | null;
  comparison: WrappedYearComparison | null;
  persona: WrappedPersona;
  tastes: WrappedTypeTaste[];
}

export interface WrappedYearOverview {
  year: number;
  isYearToDate: boolean;
  minutes: number;
  sessions: number;
  topSeries: WrappedSeriesKey | null;
}

@Injectable()
export class WrappedService {
  constructor(
    private readonly activityService: ActivityService,
    private readonly prisma: PrismaService,
    private readonly tvRewatchService: TvRewatchService,
  ) { }

  static isWrappedSeason(now = new Date()): boolean {
    return now.getMonth() === WRAPPED_RELEASE_MONTH;
  }

  static yearRange(year: number, now = new Date()): DateRange {
    const from = new Date(year, 0, 1);
    if (year === now.getFullYear()) {
      return {
        from,
        to: new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          23,
          59,
          59,
          999,
        ),
      };
    }
    return { from, to: new Date(year + 1, 0, 1, 0, 0, 0, -1) };
  }

  // The current year compares like-for-like with the same 1 Jan → today window of last year.
  static previousYearRange(year: number, now = new Date()): DateRange {
    const previous = year - 1;
    if (year === now.getFullYear()) {
      return {
        from: new Date(previous, 0, 1),
        to: new Date(previous, now.getMonth(), now.getDate(), 23, 59, 59, 999),
      };
    }
    return WrappedService.yearRange(previous, now);
  }

  // One lightweight query powers both the "Your Wraps" year cards and year availability checks.
  async yearOverviews(userId: string, now = new Date()): Promise<WrappedYearOverview[]> {
    const rows = await this.prisma.logEntry.findMany({
      where: { userId, excludeFromStats: false, loggedAt: { lte: now } },
      select: { loggedAt: true, duration: true, mediaItem: { select: { type: true } } },
    });
    const currentYear = now.getFullYear();
    const years = new Map<number, { minutes: number; sessions: number; seriesMinutes: Map<WrappedSeriesKey, number> }>();
    for (const row of rows) {
      const year = row.loggedAt.getFullYear();
      const current = years.get(year) ?? { minutes: 0, sessions: 0, seriesMinutes: new Map() };
      const series = seriesKeyForType(row.mediaItem.type);
      current.minutes += row.duration ?? 0;
      current.sessions += 1;
      current.seriesMinutes.set(series, (current.seriesMinutes.get(series) ?? 0) + (row.duration ?? 0));
      years.set(year, current);
    }

    return [...years.entries()]
      .filter(([year]) => year < currentYear || (year === currentYear && WrappedService.isWrappedSeason(now)))
      .sort(([left], [right]) => right - left)
      .map(([year, totals]) => ({
        year,
        isYearToDate: year === currentYear,
        minutes: totals.minutes,
        sessions: totals.sessions,
        topSeries: WRAPPED_SERIES
          .filter((series) => totals.seriesMinutes.has(series.key))
          .sort((left, right) =>
            (totals.seriesMinutes.get(right.key) ?? 0) - (totals.seriesMinutes.get(left.key) ?? 0))[0]?.key ?? null,
      }));
  }

  async availableYears(userId: string, now = new Date()): Promise<number[]> {
    const overviews = await this.yearOverviews(userId, now);
    return overviews.map((overview) => overview.year);
  }

  async hasActivityInYear(
    userId: string,
    year: number,
    now = new Date(),
  ): Promise<boolean> {
    const range = WrappedService.yearRange(year, now);
    const entry = await this.prisma.logEntry.findFirst({
      where: {
        userId,
        excludeFromStats: false,
        loggedAt: { gte: range.from, lte: range.to },
      },
      select: { id: true },
    });
    return entry !== null;
  }

  async buildWrapped(
    userId: string,
    year: number,
    now = new Date(),
  ): Promise<WrappedSummary | null> {
    const range = WrappedService.yearRange(year, now);
    const previousRange = WrappedService.previousYearRange(year, now);
    // Full history (including stats-excluded backfills, which only count as "seen before") powers firsts,
    // the year-over-year comparison, and the persona chain in a single query.
    const history = await this.activityService.findByUser(userId, { dateTo: range.to });
    const statsHistory = history.filter((entry) => !entry.excludeFromStats);
    const inRange = (entry: ActivityEntryWithMedia, window: DateRange) =>
      entry.loggedAt >= window.from && entry.loggedAt <= window.to;
    const entries = statsHistory.filter((entry) => inRange(entry, range));

    if (entries.length === 0) {
      return null;
    }

    const previousEntries = statsHistory.filter((entry) => inRange(entry, previousRange));
    const previouslyLoggedItemIds = new Set(
      history.filter((entry) => entry.loggedAt < range.from).map((entry) => rollUpItem(entry).id),
    );
    const highlights = calculateTypeHighlights(entries);
    const [itemGenres, tvRewatches] = await Promise.all([
      this.findItemGenres(userId, [...new Set(entries.map((entry) => rollUpItem(entry).id))]),
      highlights.tv ? this.tvRewatchService.findRewatches(userId, range) : Promise.resolve([]),
    ]);
    if (highlights.tv) {
      highlights.tv.rewatches = tvRewatches;
    }

    return {
      year,
      range,
      isYearToDate: year === now.getFullYear(),
      totals: calculateTotals(entries),
      mix: calculateMix(entries),
      rhythm: calculateRhythm(entries),
      firsts: calculateFirsts(entries, previouslyLoggedItemIds),
      topItems: rankItems(entries, 5),
      highlights,
      genres: calculateGenres(entries, itemGenres),
      subgenres: calculateSubgenres(entries, itemGenres),
      genreOfYear: calculateGenreOfYear(entries, itemGenres),
      comparison: calculateYearComparison(entries, previousEntries, year - 1),
      persona: WrappedService.resolvePersona(history, year, now),
      tastes: calculateTypeTastes(entries, itemGenres),
    };
  }

  // Personas resolve oldest year first so a year never repeats the title shown for the calendar year before it,
  // and every year's page agrees with its neighbours.
  static resolvePersona(
    history: ActivityEntryWithMedia[],
    year: number,
    now = new Date(),
  ): WrappedPersona {
    const byYear = new Map<number, ActivityEntryWithMedia[]>();
    for (const entry of history) {
      const entryYear = entry.loggedAt.getFullYear();
      byYear.set(entryYear, [...(byYear.get(entryYear) ?? []), entry]);
    }

    const firstYear = Math.min(year, ...byYear.keys());
    const seenItemIds = new Set<string>();
    let persona: WrappedPersona | null = null;
    let previousKey: WrappedPersonaKey | null = null;
    for (let current = firstYear; current <= year; current += 1) {
      const range = WrappedService.yearRange(current, now);
      const yearEntries = byYear.get(current) ?? [];
      const statsEntries = yearEntries.filter(
        (entry) => !entry.excludeFromStats && entry.loggedAt <= range.to,
      );
      persona = statsEntries.length > 0
        ? choosePersona(buildPersonaInput(statsEntries, seenItemIds), previousKey)
        : null;
      previousKey = persona?.key ?? null;
      for (const entry of yearEntries) {
        seenItemIds.add(rollUpItem(entry).id);
      }
    }

    return persona ?? choosePersona(buildPersonaInput([], seenItemIds));
  }

  // Each item's main genre (user pick, else provider's first genre) and subgenres (other genres plus promoted
  // keyword themes such as LGBTQ+), resolved exactly as on the item page so Wrapped and the collection agree.
  private async findItemGenres(userId: string, itemIds: string[]): Promise<Map<string, WrappedItemGenres>> {
    const itemGenres = new Map<string, WrappedItemGenres>();
    if (itemIds.length === 0) {
      return itemGenres;
    }
    const rows = await this.prisma.mediaItemTag.findMany({
      where: { userId, mediaItemId: { in: itemIds }, source: TagLinkSource.PROVIDER },
      select: {
        mediaItemId: true,
        isGenre: true,
        genreRank: true,
        mediaItem: { select: { type: true, mainGenre: true } },
        tag: { select: { displayName: true } },
      },
    });
    const rowsByItem = new Map<string, typeof rows>();
    for (const row of rows) {
      rowsByItem.set(row.mediaItemId, [...(rowsByItem.get(row.mediaItemId) ?? []), row]);
    }
    for (const [itemId, itemRows] of rowsByItem) {
      const { mediaItem } = itemRows[0];
      const resolved = resolveItemGenres(
        itemRows.map((row) => ({
          label: row.tag.displayName,
          isGenre: row.isGenre,
          genreRank: row.genreRank,
          source: TagLinkSource.PROVIDER,
        })),
        seriesKeyForType(mediaItem.type),
        mediaItem.mainGenre,
      );
      itemGenres.set(itemId, { main: resolved.main, subgenres: resolved.subgenres });
    }
    return itemGenres;
  }
}
