import {
  WRAPPED_SERIES,
  type WrappedMixSlice,
  type WrappedSeriesKey,
} from "../modules/stats/wrapped.calculations";
import type { WrappedSummary, WrappedYearOverview } from "../modules/stats/wrapped.service";
import { genreIcon } from "../modules/stats/genre-vocabulary";
import { formatDuration } from "./activity-view-model";
import { funFact } from "./wrapped-fun-facts";
import { accentClasses, buildWrappedTheme } from "./wrapped-theme";
import { buildTypeBlocks } from "./wrapped-type-blocks";
import { formatDate, formatShortDate, percentOf, plural, SERIES_ICONS, toItemView, toRankedView } from "./wrapped-utils";

export {
  type AccentClasses,
  buildWrappedTheme,
  SHAPE_FRAME,
  type WrappedShape,
  type WrappedShapeCluster,
  type WrappedShapeKind,
  type WrappedTheme,
} from "./wrapped-theme";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// Largest-remainder rounding keeps the waffle at exactly 100 cells.
export const buildWaffleCells = (mix: WrappedMixSlice[]): Array<{ fill: string; label: string }> => {
  const totalMinutes = mix.reduce((sum, slice) => sum + slice.minutes, 0);
  const weightOf = (slice: WrappedMixSlice) => (totalMinutes > 0 ? slice.minutes : slice.sessions);
  const totalWeight = mix.reduce((sum, slice) => sum + weightOf(slice), 0);
  if (totalWeight === 0) {
    return [];
  }

  const shares = mix.map((slice) => {
    const exact = (weightOf(slice) / totalWeight) * 100;
    return { slice, cells: Math.floor(exact), remainder: exact - Math.floor(exact) };
  });
  let remaining = 100 - shares.reduce((sum, share) => sum + share.cells, 0);
  for (const share of [...shares].sort((left, right) => right.remainder - left.remainder)) {
    if (remaining <= 0) {
      break;
    }
    share.cells += 1;
    remaining -= 1;
  }

  return shares.flatMap((share) =>
    Array.from({ length: share.cells }, () => ({
      fill: accentClasses(share.slice.key).fill,
      label: share.slice.label,
    })));
};

const buildComparison = (summary: WrappedSummary) => {
  const comparison = summary.comparison;
  if (!comparison) {
    return null;
  }

  const direction = comparison.minutesDelta > 0 ? "up" : comparison.minutesDelta < 0 ? "down" : "flat";
  const percentLabel = comparison.minutesDeltaPercent === null
    ? null
    : `${comparison.minutesDeltaPercent > 0 ? "+" : ""}${comparison.minutesDeltaPercent}%`;
  const headline = direction === "up"
    ? `You turned it up in ${summary.year}.`
    : direction === "down"
      ? `${summary.year} was a little more chilled.`
      : "Perfectly balanced, as all things should be.";

  return {
    previousYear: comparison.previousYear,
    previousWindowLabel: summary.isYearToDate ? `${comparison.previousYear} (same dates)` : String(comparison.previousYear),
    isUp: direction === "up",
    isDown: direction === "down",
    headline,
    percentLabel,
    minutesDeltaLabel: `${comparison.minutesDelta >= 0 ? "+" : "-"}${formatDuration(Math.abs(comparison.minutesDelta))}`,
    previousDuration: formatDuration(comparison.previousMinutes),
    currentDuration: formatDuration(summary.totals.minutes),
    sessionsDeltaLabel: `${comparison.sessionsDelta >= 0 ? "+" : ""}${comparison.sessionsDelta.toLocaleString("en-GB")}`,
    biggestGrowth: comparison.biggestGrowth
      ? {
        label: comparison.biggestGrowth.label,
        duration: formatDuration(comparison.biggestGrowth.minutesDelta),
        icon: SERIES_ICONS[comparison.biggestGrowth.key],
        accentClasses: accentClasses(comparison.biggestGrowth.key),
      }
      : null,
  };
};

const TASTE_PHRASES: Record<WrappedSeriesKey, (genre: string) => string> = {
  music: (genre) => `with a soundtrack of ${genre}`,
  tv: (genre) => `with a taste for ${genre} TV`,
  movie: (genre) => `with a love of ${genre} films`,
  game: (genre) => `with a knack for ${genre} games`,
  boardgame: (genre) => `with a thing for ${genre} board games`,
};

// One badge per media type the title isn't already about; music falls back to its most-replayed track.
const GENRE_UNITS: Record<WrappedSeriesKey, { singular: string; plural: string; typeLabel: string }> = {
  tv: { singular: "show", plural: "shows", typeLabel: "TV" },
  movie: { singular: "film", plural: "films", typeLabel: "films" },
  game: { singular: "game", plural: "games", typeLabel: "games" },
  boardgame: { singular: "board game", plural: "board games", typeLabel: "board games" },
  music: { singular: "track", plural: "tracks", typeLabel: "music" },
};

const listJoin = (values: string[]): string =>
  values.length <= 1 ? (values[0] ?? "") : `${values.slice(0, -1).join(", ")} and ${values[values.length - 1]}`;

// Words for "A very ___ year"; genres without one use their own name ("A very RPG year").
const GENRE_YEAR_WORDS: Record<string, string> = {
  "LGBTQ+": "queer",
  "Boys' Love": "BL",
  "Girls' Love": "GL",
  "Sci-Fi": "sci-fi",
  Fantasy: "magical",
  Horror: "spooky",
  Comedy: "funny",
  Romance: "romantic",
  Drama: "dramatic",
  Mystery: "mysterious",
  Thriller: "thrilling",
  Action: "action-packed",
  Adventure: "adventurous",
  Family: "wholesome",
  Animation: "animated",
  Documentary: "curious",
  Crime: "crime-filled",
  History: "historic",
  Music: "musical",
  Sports: "sporty",
  "Slice of Life": "cosy",
  RPG: "epic",
  Strategy: "strategic",
  Puzzle: "puzzling",
  Racing: "fast",
  Fighting: "scrappy",
  Party: "partying",
  Pop: "pop",
  Rock: "rocking",
  Electronic: "electric",
  Chill: "chilled",
  Jazz: "jazzy",
};

const buildGenreOfYear = (summary: WrappedSummary) => {
  const genre = summary.genreOfYear;
  if (!genre) {
    return null;
  }
  return {
    name: genre.name,
    headline: `A very ${GENRE_YEAR_WORDS[genre.name] ?? genre.name} year`,
    icon: genreIcon(genre.name),
    kindLabel: genre.kind === "main" ? "Your top main genre" : "Your top subgenre",
    duration: formatDuration(genre.minutes),
    typesLabel: listJoin(genre.byType.map((type) => GENRE_UNITS[type.key].typeLabel)),
    byType: genre.byType.map((type) => ({
      label: plural(type.items, GENRE_UNITS[type.key].singular, GENRE_UNITS[type.key].plural),
      icon: SERIES_ICONS[type.key],
      accentClasses: accentClasses(type.key),
    })),
  };
};

const buildTasteBadges = (summary: WrappedSummary) =>
  summary.tastes.flatMap((taste) => {
    if (taste.key === summary.persona.seriesKey) {
      return [];
    }
    const label = taste.genre
      ? TASTE_PHRASES[taste.key](taste.genre)
      : taste.key === "music" && taste.topItem && taste.topItem.plays > 1
        ? `with ${taste.topItem.title} on repeat`
        : null;
    const icon = taste.key === "music" ? "headphones" : SERIES_ICONS[taste.key];
    return label ? [{ label, icon, accentClasses: accentClasses(taste.key) }] : [];
  });

export const buildWrappedViewModel = (summary: WrappedSummary) => {
  const { totals, rhythm, firsts } = summary;
  const peakMonthMinutes = Math.max(...rhythm.monthlyMinutes, 0);
  const lastMonth = summary.isYearToDate ? summary.range.to.getMonth() : 11;
  const discoveredTotal = firsts.newCount + firsts.returningCount;
  const topGenreMinutes = summary.genres[0]?.minutes ?? 0;
  const topItems = summary.topItems.map((item, index) => toRankedView(item, index));

  return {
    year: summary.year,
    isYearToDate: summary.isYearToDate,
    theme: buildWrappedTheme(summary.year),
    rangeLabel: `${formatShortDate(summary.range.from)} – ${formatDate(summary.range.to, true)}`,
    persona: { ...summary.persona, accentClasses: accentClasses(summary.persona.accent) },
    tasteBadges: buildTasteBadges(summary),
    big: {
      hours: Math.round(totals.minutes / 60),
      hoursLabel: Math.round(totals.minutes / 60).toLocaleString("en-GB"),
      sessions: totals.sessions,
      sessionsLabel: totals.sessions.toLocaleString("en-GB"),
      activeDays: totals.activeDays,
      distinctItems: totals.distinctItems,
      distinctItemsLabel: totals.distinctItems.toLocaleString("en-GB"),
      duration: formatDuration(totals.minutes),
      funFact: funFact(totals.minutes, summary.year),
    },
    mix: summary.mix.map((slice) => ({
      label: slice.label,
      icon: SERIES_ICONS[slice.key],
      accentClasses: accentClasses(slice.key),
      duration: formatDuration(slice.minutes),
      percent: percentOf(
        totals.minutes > 0 ? slice.minutes : slice.sessions,
        totals.minutes > 0 ? totals.minutes : totals.sessions,
      ),
    })),
    topMix: summary.mix[0]
      ? { label: summary.mix[0].label, accentClasses: accentClasses(summary.mix[0].key) }
      : null,
    waffle: buildWaffleCells(summary.mix),
    rhythm: {
      streak: rhythm.longestStreak && rhythm.longestStreak.days > 1
        ? {
          days: rhythm.longestStreak.days,
          rangeLabel: `${formatShortDate(rhythm.longestStreak.from)} – ${formatShortDate(rhythm.longestStreak.to)}`,
        }
        : null,
      busiestDay: rhythm.busiestDay
        ? {
          dateLabel: formatDate(rhythm.busiestDay.date),
          duration: formatDuration(rhythm.busiestDay.minutes),
          sessions: plural(rhythm.busiestDay.sessions, "session"),
        }
        : null,
      busiestMonth: rhythm.busiestMonth
        ? { label: MONTHS[rhythm.busiestMonth.month], duration: formatDuration(rhythm.busiestMonth.minutes) }
        : null,
      favouriteWeekday: rhythm.favouriteWeekday ? WEEKDAYS[rhythm.favouriteWeekday.weekday] : null,
      monthBars: rhythm.monthlyMinutes.slice(0, lastMonth + 1).map((minutes, month) => ({
        label: MONTHS[month].slice(0, 3),
        name: MONTHS[month],
        duration: formatDuration(minutes),
        height: peakMonthMinutes > 0 ? Math.max(percentOf(minutes, peakMonthMinutes), minutes > 0 ? 4 : 0) : 0,
        isPeak: peakMonthMinutes > 0 && minutes === peakMonthMinutes,
      })),
      hasMonthBars: peakMonthMinutes > 0,
    },
    firsts: {
      firstEntry: firsts.firstEntry
        ? { ...toItemView(firsts.firstEntry.item), dateLabel: formatDate(firsts.firstEntry.loggedAt) }
        : null,
      newCount: firsts.newCount,
      returningCount: firsts.returningCount,
      newPercent: percentOf(firsts.newCount, discoveredTotal),
      hasDiscoverySplit: discoveredTotal > 0,
      topNewDiscovery: firsts.topNewDiscovery ? toRankedView(firsts.topNewDiscovery, 0) : null,
    },
    numberOne: topItems[0] ?? null,
    runnersUp: topItems.slice(1),
    typeBlocks: buildTypeBlocks(summary),
    genres: summary.genres.map((genre, index) => ({
      rank: index + 1,
      name: genre.name,
      icon: genreIcon(genre.name),
      duration: formatDuration(genre.minutes),
      items: plural(genre.items, "item"),
      width: Math.max(percentOf(genre.minutes, topGenreMinutes), 8),
    })),
    subgenres: summary.subgenres.slice(0, 4).map((genre) => ({ name: genre.name, icon: genreIcon(genre.name) })),
    genreOfYear: buildGenreOfYear(summary),
    comparison: buildComparison(summary),
  };
};

export const buildWrappedIndexViewModel = (overviews: WrappedYearOverview[]) => ({
  hasCards: overviews.length > 0,
  cards: overviews.map((overview) => ({
    year: overview.year,
    url: `/wrapped/${overview.year}`,
    isYearToDate: overview.isYearToDate,
    theme: buildWrappedTheme(overview.year),
    duration: formatDuration(overview.minutes),
    sessions: plural(overview.sessions, "session"),
    topLabel: WRAPPED_SERIES.find((series) => series.key === overview.topSeries)?.label ?? null,
  })),
});

export type WrappedViewModel = ReturnType<typeof buildWrappedViewModel>;
