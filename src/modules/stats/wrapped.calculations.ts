import { MediaType } from "@prisma/client";
import type { ActivityEntryWithMedia } from "../activity/activity.service";
import type { TvShowRewatch } from "./tv-rewatch.service";

export type WrappedSeriesKey = "movie" | "tv" | "game" | "boardgame" | "music";

export const WRAPPED_SERIES: Array<{ key: WrappedSeriesKey; label: string; color: string }> = [
  { key: "movie", label: "Movies", color: "#F59E0B" },
  { key: "tv", label: "TV", color: "#3B82F6" },
  { key: "game", label: "Games", color: "#22C55E" },
  { key: "boardgame", label: "Board games", color: "#F97316" },
  { key: "music", label: "Music", color: "#EC4899" },
];

export interface WrappedItemRef {
  id: string;
  type: MediaType;
  title: string;
  imageUrl: string | null;
  year: number | null;
}

export interface WrappedRankedItem {
  item: WrappedItemRef;
  minutes: number;
  sessions: number;
}

export interface WrappedTotals {
  minutes: number;
  sessions: number;
  activeDays: number;
  distinctItems: number;
}

export interface WrappedMixSlice {
  key: WrappedSeriesKey;
  label: string;
  color: string;
  minutes: number;
  sessions: number;
}

export interface WrappedStreak {
  days: number;
  from: Date;
  to: Date;
}

export interface WrappedRhythm {
  longestStreak: WrappedStreak | null;
  busiestDay: { date: Date; minutes: number; sessions: number } | null;
  busiestMonth: { month: number; minutes: number; sessions: number } | null;
  favouriteWeekday: { weekday: number; minutes: number; sessions: number } | null;
  monthlyMinutes: number[];
}

export interface WrappedFirsts {
  firstEntry: { item: WrappedItemRef; loggedAt: Date } | null;
  newCount: number;
  returningCount: number;
  topNewDiscovery: WrappedRankedItem | null;
}

export interface WrappedTvHighlights {
  minutes: number;
  episodes: number;
  shows: number;
  topShows: WrappedRankedItem[];
  rewatches: TvShowRewatch[];
  biggestBinge: { item: WrappedItemRef; date: Date; episodes: number; minutes: number } | null;
}

export interface WrappedMovieHighlights {
  minutes: number;
  watches: number;
  movies: number;
  topMovies: WrappedRankedItem[];
  rewatches: WrappedRankedItem[];
  favouriteDecade: { decade: number; movies: number } | null;
  oldestMovie: WrappedItemRef | null;
}

export interface WrappedGameHighlights {
  minutes: number;
  sessions: number;
  games: number;
  topGames: WrappedRankedItem[];
  platforms: Array<{ name: string; minutes: number; sessions: number }>;
  longestSession: { item: WrappedItemRef; minutes: number; date: Date } | null;
}

export interface WrappedBoardGameHighlights {
  minutes: number;
  plays: number;
  games: number;
  topGames: WrappedRankedItem[];
  wins: number;
  losses: number;
  winRate: number | null;
  favouritePlayerCount: { players: number; plays: number } | null;
}

export interface WrappedMusicHighlights {
  minutes: number;
  plays: number;
  tracks: number;
  topTracks: WrappedRankedItem[];
}

export interface WrappedTypeHighlights {
  tv: WrappedTvHighlights | null;
  movies: WrappedMovieHighlights | null;
  games: WrappedGameHighlights | null;
  boardGames: WrappedBoardGameHighlights | null;
  music: WrappedMusicHighlights | null;
}

export interface WrappedGenre {
  name: string;
  minutes: number;
  items: number;
}

export interface WrappedItemGenres {
  main: string | null;
  subgenres: readonly string[];
}

// Rolled-up item id (shows for episodes) -> that item's main genre and subgenres.
export type WrappedItemGenreMap = ReadonlyMap<string, WrappedItemGenres>;

export interface WrappedLeadGenre extends WrappedGenre {
  kind: "main" | "subgenre";
}

export interface WrappedGenreOfYear extends WrappedLeadGenre {
  byType: Array<{ key: WrappedSeriesKey; items: number }>;
}

export interface WrappedYearComparison {
  previousYear: number;
  previousMinutes: number;
  previousSessions: number;
  minutesDelta: number;
  minutesDeltaPercent: number | null;
  sessionsDelta: number;
  biggestGrowth: { key: WrappedSeriesKey; label: string; minutesDelta: number } | null;
}

export type WrappedPersonaKey =
  | "music-lover"
  | "binge-captain"
  | "box-set-boss"
  | "film-buff"
  | "controller-champion"
  | "tabletop-tactician"
  | "unstoppable"
  | "marathon-gamer"
  | "explorer"
  | "comfort-watcher"
  | "weekend-warrior"
  | "all-rounder"
  | "main-character"
  | "wildcard";

export interface WrappedPersonaInput {
  mix: WrappedMixSlice[];
  longestStreakDays: number;
  biggestBingeEpisodes: number;
  newItemShare: number | null;
  favouriteWeekday: number | null;
  movieRewatches: number;
  longestGameSessionMinutes: number;
}

export interface WrappedTypeTaste {
  key: WrappedSeriesKey;
  genre: string | null;
  topItem: { title: string; plays: number } | null;
}

export interface WrappedPersona {
  key: WrappedPersonaKey;
  // The media type this title is about; its taste badge is hidden so the badges add something new.
  seriesKey: WrappedSeriesKey | null;
  title: string;
  tagline: string;
  accent: string;
  icon: string;
}

export const seriesKeyForType = (type: MediaType): WrappedSeriesKey => {
  if (type === MediaType.MOVIE) {
    return "movie";
  }
  if (type === MediaType.TV_SHOW || type === MediaType.TV_EPISODE) {
    return "tv";
  }
  if (type === MediaType.GAME) {
    return "game";
  }
  if (type === MediaType.BOARD_GAME) {
    return "boardgame";
  }
  return "music";
};

// TV episodes roll up to their parent show so shows (not individual episodes) are ranked.
export const rollUpItem = (entry: ActivityEntryWithMedia): WrappedItemRef => {
  const media = entry.mediaItem.type === MediaType.TV_EPISODE && entry.mediaItem.parent
    ? entry.mediaItem.parent
    : entry.mediaItem;
  return {
    id: media.id,
    type: media.type,
    title: media.title,
    imageUrl: media.imageUrl,
    year: media.year,
  };
};

export const rolledUpItemId = (mediaItem: { id: string; parentId: string | null; type: MediaType }): string =>
  mediaItem.type === MediaType.TV_EPISODE && mediaItem.parentId ? mediaItem.parentId : mediaItem.id;

const minutesOf = (entry: ActivityEntryWithMedia): number => entry.duration ?? 0;

const dayNumber = (date: Date): number =>
  Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);

const dateFromDayNumber = (day: number): Date => {
  const utc = new Date(day * 86_400_000);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
};

const sortEntriesChronologically = (entries: ActivityEntryWithMedia[]): ActivityEntryWithMedia[] =>
  [...entries].sort((left, right) => {
    const diff = left.loggedAt.getTime() - right.loggedAt.getTime();
    return diff !== 0 ? diff : left.id.localeCompare(right.id);
  });

// Rank by minutes, then sessions; ties keep a stable alphabetical order so output is deterministic.
const byScore = <T extends { minutes: number; sessions: number }>(
  left: T & { tieBreak: string },
  right: T & { tieBreak: string },
): number =>
  right.minutes - left.minutes
  || right.sessions - left.sessions
  || left.tieBreak.localeCompare(right.tieBreak);

export const rankItems = (
  entries: ActivityEntryWithMedia[],
  limit: number,
  rankBy: "minutes" | "sessions" = "minutes",
): WrappedRankedItem[] => {
  const grouped = new Map<string, WrappedRankedItem>();
  for (const entry of entries) {
    const item = rollUpItem(entry);
    const current = grouped.get(item.id) ?? { item, minutes: 0, sessions: 0 };
    current.minutes += minutesOf(entry);
    current.sessions += 1;
    grouped.set(item.id, current);
  }

  return [...grouped.values()]
    .sort((left, right) => {
      if (rankBy === "sessions") {
        return right.sessions - left.sessions
          || right.minutes - left.minutes
          || left.item.title.localeCompare(right.item.title);
      }
      return byScore(
        { ...left, tieBreak: left.item.title },
        { ...right, tieBreak: right.item.title },
      );
    })
    .slice(0, limit);
};

const distinctItemCount = (entries: ActivityEntryWithMedia[]): number =>
  new Set(entries.map((entry) => rollUpItem(entry).id)).size;

export const calculateTotals = (entries: ActivityEntryWithMedia[]): WrappedTotals => ({
  minutes: entries.reduce((sum, entry) => sum + minutesOf(entry), 0),
  sessions: entries.length,
  activeDays: new Set(entries.map((entry) => dayNumber(entry.loggedAt))).size,
  distinctItems: distinctItemCount(entries),
});

export const calculateMix = (entries: ActivityEntryWithMedia[]): WrappedMixSlice[] => {
  const totals = new Map<WrappedSeriesKey, { minutes: number; sessions: number }>();
  for (const entry of entries) {
    const key = seriesKeyForType(entry.mediaItem.type);
    const current = totals.get(key) ?? { minutes: 0, sessions: 0 };
    current.minutes += minutesOf(entry);
    current.sessions += 1;
    totals.set(key, current);
  }

  return WRAPPED_SERIES
    .filter((series) => totals.has(series.key))
    .map((series) => ({ ...series, ...(totals.get(series.key) ?? { minutes: 0, sessions: 0 }) }))
    .sort((left, right) => right.minutes - left.minutes || right.sessions - left.sessions);
};

export const longestStreak = (entries: ActivityEntryWithMedia[]): WrappedStreak | null => {
  const days = [...new Set(entries.map((entry) => dayNumber(entry.loggedAt)))].sort((a, b) => a - b);
  if (days.length === 0) {
    return null;
  }

  let bestStart = days[0];
  let bestLength = 1;
  let runStart = days[0];
  let runLength = 1;
  for (let index = 1; index < days.length; index += 1) {
    if (days[index] === days[index - 1] + 1) {
      runLength += 1;
    } else {
      runStart = days[index];
      runLength = 1;
    }
    if (runLength > bestLength) {
      bestLength = runLength;
      bestStart = runStart;
    }
  }

  return {
    days: bestLength,
    from: dateFromDayNumber(bestStart),
    to: dateFromDayNumber(bestStart + bestLength - 1),
  };
};

const busiestBucket = <K>(
  entries: ActivityEntryWithMedia[],
  keyFor: (entry: ActivityEntryWithMedia) => K,
): { key: K; minutes: number; sessions: number } | null => {
  const buckets = new Map<K, { minutes: number; sessions: number }>();
  for (const entry of entries) {
    const key = keyFor(entry);
    const current = buckets.get(key) ?? { minutes: 0, sessions: 0 };
    current.minutes += minutesOf(entry);
    current.sessions += 1;
    buckets.set(key, current);
  }

  let best: { key: K; minutes: number; sessions: number } | null = null;
  for (const [key, value] of buckets) {
    if (
      !best
      || value.minutes > best.minutes
      || (value.minutes === best.minutes && value.sessions > best.sessions)
    ) {
      best = { key, ...value };
    }
  }
  return best;
};

export const calculateRhythm = (entries: ActivityEntryWithMedia[]): WrappedRhythm => {
  const chronological = sortEntriesChronologically(entries);
  const busiestDay = busiestBucket(chronological, (entry) => dayNumber(entry.loggedAt));
  const busiestMonth = busiestBucket(chronological, (entry) => entry.loggedAt.getMonth());
  const favouriteWeekday = busiestBucket(chronological, (entry) => (entry.loggedAt.getDay() + 6) % 7);
  const monthlyMinutes = Array.from({ length: 12 }, () => 0);
  for (const entry of entries) {
    monthlyMinutes[entry.loggedAt.getMonth()] += minutesOf(entry);
  }

  return {
    longestStreak: longestStreak(entries),
    busiestDay: busiestDay
      ? { date: dateFromDayNumber(busiestDay.key), minutes: busiestDay.minutes, sessions: busiestDay.sessions }
      : null,
    busiestMonth: busiestMonth
      ? { month: busiestMonth.key, minutes: busiestMonth.minutes, sessions: busiestMonth.sessions }
      : null,
    favouriteWeekday: favouriteWeekday
      ? { weekday: favouriteWeekday.key, minutes: favouriteWeekday.minutes, sessions: favouriteWeekday.sessions }
      : null,
    monthlyMinutes,
  };
};

export const calculateFirsts = (
  entries: ActivityEntryWithMedia[],
  previouslyLoggedItemIds: ReadonlySet<string>,
): WrappedFirsts => {
  const chronological = sortEntriesChronologically(entries);
  const first = chronological[0];
  const itemIds = new Set(entries.map((entry) => rollUpItem(entry).id));
  const newEntries = entries.filter((entry) => !previouslyLoggedItemIds.has(rollUpItem(entry).id));
  const newCount = new Set(newEntries.map((entry) => rollUpItem(entry).id)).size;

  return {
    firstEntry: first ? { item: rollUpItem(first), loggedAt: first.loggedAt } : null,
    newCount,
    returningCount: itemIds.size - newCount,
    topNewDiscovery: rankItems(newEntries, 1)[0] ?? null,
  };
};

const entriesForSeries = (entries: ActivityEntryWithMedia[], key: WrappedSeriesKey) =>
  entries.filter((entry) => seriesKeyForType(entry.mediaItem.type) === key);

const sumMinutes = (entries: ActivityEntryWithMedia[]): number =>
  entries.reduce((sum, entry) => sum + minutesOf(entry), 0);

export const calculateTvHighlights = (entries: ActivityEntryWithMedia[]): WrappedTvHighlights | null => {
  const tvEntries = entriesForSeries(entries, "tv");
  if (tvEntries.length === 0) {
    return null;
  }

  const binges = new Map<string, { item: WrappedItemRef; day: number; episodes: number; minutes: number }>();
  for (const entry of sortEntriesChronologically(tvEntries)) {
    const item = rollUpItem(entry);
    const day = dayNumber(entry.loggedAt);
    const key = `${item.id}:${day}`;
    const current = binges.get(key) ?? { item, day, episodes: 0, minutes: 0 };
    current.episodes += 1;
    current.minutes += minutesOf(entry);
    binges.set(key, current);
  }
  let biggest: { item: WrappedItemRef; day: number; episodes: number; minutes: number } | null = null;
  for (const binge of binges.values()) {
    if (
      !biggest
      || binge.episodes > biggest.episodes
      || (binge.episodes === biggest.episodes && binge.minutes > biggest.minutes)
    ) {
      biggest = binge;
    }
  }

  return {
    minutes: sumMinutes(tvEntries),
    episodes: tvEntries.length,
    shows: distinctItemCount(tvEntries),
    topShows: rankItems(tvEntries, 5),
    rewatches: [],
    biggestBinge: biggest && biggest.episodes >= 2
      ? {
        item: biggest.item,
        date: dateFromDayNumber(biggest.day),
        episodes: biggest.episodes,
        minutes: biggest.minutes,
      }
      : null,
  };
};

export const calculateMovieHighlights = (entries: ActivityEntryWithMedia[]): WrappedMovieHighlights | null => {
  const movieEntries = entriesForSeries(entries, "movie");
  if (movieEntries.length === 0) {
    return null;
  }

  const ranked = rankItems(movieEntries, Number.POSITIVE_INFINITY, "sessions");
  const distinct = ranked.map((ranking) => ranking.item);
  const decades = new Map<number, number>();
  for (const movie of distinct) {
    if (movie.year) {
      const decade = Math.floor(movie.year / 10) * 10;
      decades.set(decade, (decades.get(decade) ?? 0) + 1);
    }
  }
  let favouriteDecade: { decade: number; movies: number } | null = null;
  for (const [decade, count] of decades) {
    if (!favouriteDecade || count > favouriteDecade.movies || (count === favouriteDecade.movies && decade > favouriteDecade.decade)) {
      favouriteDecade = { decade, movies: count };
    }
  }
  const oldestMovie = distinct
    .filter((movie) => movie.year)
    .sort((left, right) => (left.year ?? 0) - (right.year ?? 0) || left.title.localeCompare(right.title))[0] ?? null;

  return {
    minutes: sumMinutes(movieEntries),
    watches: movieEntries.length,
    movies: distinct.length,
    topMovies: rankItems(movieEntries, 5),
    rewatches: ranked.filter((ranking) => ranking.sessions > 1).slice(0, 3),
    favouriteDecade,
    oldestMovie,
  };
};

export const calculateGameHighlights = (entries: ActivityEntryWithMedia[]): WrappedGameHighlights | null => {
  const gameEntries = entriesForSeries(entries, "game");
  if (gameEntries.length === 0) {
    return null;
  }

  const platforms = new Map<string, { name: string; minutes: number; sessions: number }>();
  for (const entry of gameEntries) {
    const name = entry.platform?.trim();
    if (!name) {
      continue;
    }
    const current = platforms.get(name.toLowerCase()) ?? { name, minutes: 0, sessions: 0 };
    current.minutes += minutesOf(entry);
    current.sessions += 1;
    platforms.set(name.toLowerCase(), current);
  }
  const longest = sortEntriesChronologically(gameEntries)
    .reduce<ActivityEntryWithMedia | null>(
      (best, entry) => (!best || minutesOf(entry) > minutesOf(best) ? entry : best),
      null,
    );

  return {
    minutes: sumMinutes(gameEntries),
    sessions: gameEntries.length,
    games: distinctItemCount(gameEntries),
    topGames: rankItems(gameEntries, 5),
    platforms: [...platforms.values()].sort((left, right) => right.minutes - left.minutes || right.sessions - left.sessions),
    longestSession: longest && minutesOf(longest) > 0
      ? { item: rollUpItem(longest), minutes: minutesOf(longest), date: longest.loggedAt }
      : null,
  };
};

export const calculateBoardGameHighlights = (
  entries: ActivityEntryWithMedia[],
): WrappedBoardGameHighlights | null => {
  const boardEntries = entriesForSeries(entries, "boardgame");
  if (boardEntries.length === 0) {
    return null;
  }

  const wins = boardEntries.filter((entry) => entry.won === true).length;
  const losses = boardEntries.filter((entry) => entry.won === false).length;
  const playerCounts = new Map<number, number>();
  for (const entry of boardEntries) {
    if (entry.playerCount && entry.playerCount > 0) {
      playerCounts.set(entry.playerCount, (playerCounts.get(entry.playerCount) ?? 0) + 1);
    }
  }
  let favouritePlayerCount: { players: number; plays: number } | null = null;
  for (const [players, plays] of playerCounts) {
    if (!favouritePlayerCount || plays > favouritePlayerCount.plays || (plays === favouritePlayerCount.plays && players < favouritePlayerCount.players)) {
      favouritePlayerCount = { players, plays };
    }
  }

  return {
    minutes: sumMinutes(boardEntries),
    plays: boardEntries.length,
    games: distinctItemCount(boardEntries),
    topGames: rankItems(boardEntries, 5, "sessions"),
    wins,
    losses,
    winRate: wins + losses > 0 ? Math.round((wins / (wins + losses)) * 100) : null,
    favouritePlayerCount,
  };
};

export const calculateMusicHighlights = (entries: ActivityEntryWithMedia[]): WrappedMusicHighlights | null => {
  const musicEntries = entriesForSeries(entries, "music");
  if (musicEntries.length === 0) {
    return null;
  }

  return {
    minutes: sumMinutes(musicEntries),
    plays: musicEntries.length,
    tracks: distinctItemCount(musicEntries),
    topTracks: rankItems(musicEntries, 5, "sessions"),
  };
};

export const calculateTypeHighlights = (entries: ActivityEntryWithMedia[]): WrappedTypeHighlights => ({
  tv: calculateTvHighlights(entries),
  movies: calculateMovieHighlights(entries),
  games: calculateGameHighlights(entries),
  boardGames: calculateBoardGameHighlights(entries),
  music: calculateMusicHighlights(entries),
});

interface GenreTally {
  name: string;
  minutes: number;
  itemIds: Set<string>;
}

const tallyGenres = (
  entries: ActivityEntryWithMedia[],
  itemGenres: WrappedItemGenreMap,
  role: "main" | "subgenre" | "any",
): Map<string, GenreTally> => {
  const tallies = new Map<string, GenreTally>();
  for (const entry of entries) {
    const itemId = rollUpItem(entry).id;
    const genres = itemGenres.get(itemId);
    if (!genres) {
      continue;
    }
    const names = new Set([
      ...(role !== "subgenre" && genres.main ? [genres.main] : []),
      ...(role !== "main" ? genres.subgenres : []),
    ]);
    for (const name of names) {
      const tally = tallies.get(name) ?? { name, minutes: 0, itemIds: new Set<string>() };
      tally.minutes += minutesOf(entry);
      tally.itemIds.add(itemId);
      tallies.set(name, tally);
    }
  }
  return tallies;
};

const rankTallies = (tallies: Map<string, GenreTally>, limit: number): WrappedGenre[] =>
  [...tallies.values()]
    .map((tally) => ({ name: tally.name, minutes: tally.minutes, items: tally.itemIds.size }))
    .sort((left, right) =>
      right.minutes - left.minutes
      || right.items - left.items
      || left.name.localeCompare(right.name))
    .slice(0, limit);

// Top main genres: what the user's items were mainly about.
export const calculateGenres = (
  entries: ActivityEntryWithMedia[],
  itemGenres: WrappedItemGenreMap,
  limit = 5,
): WrappedGenre[] => rankTallies(tallyGenres(entries, itemGenres, "main"), limit);

// Top subgenres: the themes running through those items (e.g. LGBTQ+ from tags).
export const calculateSubgenres = (
  entries: ActivityEntryWithMedia[],
  itemGenres: WrappedItemGenreMap,
  limit = 5,
): WrappedGenre[] => rankTallies(tallyGenres(entries, itemGenres, "subgenre"), limit);

export interface GenreTypeMinutes {
  type: MediaType;
  minutes: number;
}

export interface GenreWithTypeSplit extends WrappedGenre {
  byType: GenreTypeMinutes[];
  // null when there is no previous period to compare against (e.g. all time).
  previousMinutes: number | null;
}

// Top combined genres across every media type, split by type and compared with an earlier period.
export const calculateGenresByType = (
  entries: ActivityEntryWithMedia[],
  previousEntries: ActivityEntryWithMedia[] | null,
  itemGenres: WrappedItemGenreMap,
  limit = 5,
): GenreWithTypeSplit[] => {
  const top = rankTallies(tallyGenres(entries, itemGenres, "any"), limit);
  const types = [...new Set(entries.map((entry) => rollUpItem(entry).type))];
  const tallyByType = types.map((type) => ({
    type,
    tallies: tallyGenres(entries.filter((entry) => rollUpItem(entry).type === type), itemGenres, "any"),
  }));
  const previous = previousEntries ? tallyGenres(previousEntries, itemGenres, "any") : null;
  return top.map((genre) => ({
    ...genre,
    byType: tallyByType
      .map(({ type, tallies }) => ({ type, minutes: tallies.get(genre.name)?.minutes ?? 0 }))
      .filter(({ minutes }) => minutes > 0),
    previousMinutes: previous ? previous.get(genre.name)?.minutes ?? 0 : null,
  }));
};

// The genre that leads: the top main genre, unless the top subgenre had more time (ties go to the main genre).
export const calculateLeadGenre = (
  entries: ActivityEntryWithMedia[],
  itemGenres: WrappedItemGenreMap,
): WrappedLeadGenre | null => {
  const [main] = calculateGenres(entries, itemGenres, 1);
  const [subgenre] = calculateSubgenres(entries, itemGenres, 1);
  if (main && (!subgenre || main.minutes >= subgenre.minutes)) {
    return { ...main, kind: "main" };
  }
  return subgenre ? { ...subgenre, kind: "subgenre" } : null;
};

// The lead genre, with how many items of each media type featured it (as main genre or subgenre).
export const calculateGenreOfYear = (
  entries: ActivityEntryWithMedia[],
  itemGenres: WrappedItemGenreMap,
): WrappedGenreOfYear | null => {
  const lead = calculateLeadGenre(entries, itemGenres);
  if (!lead) {
    return null;
  }
  const featuring = tallyGenres(entries, itemGenres, "any").get(lead.name);
  const itemsByType = new Map<WrappedSeriesKey, Set<string>>();
  for (const entry of entries) {
    const itemId = rollUpItem(entry).id;
    if (featuring?.itemIds.has(itemId)) {
      const series = seriesKeyForType(entry.mediaItem.type);
      itemsByType.set(series, (itemsByType.get(series) ?? new Set()).add(itemId));
    }
  }
  return {
    ...lead,
    minutes: featuring?.minutes ?? lead.minutes,
    items: featuring?.itemIds.size ?? lead.items,
    byType: WRAPPED_SERIES
      .filter((series) => itemsByType.has(series.key))
      .map((series) => ({ key: series.key, items: itemsByType.get(series.key)?.size ?? 0 })),
  };
};

export const calculateYearComparison = (
  currentEntries: ActivityEntryWithMedia[],
  previousEntries: ActivityEntryWithMedia[],
  previousYear: number,
): WrappedYearComparison | null => {
  if (previousEntries.length === 0) {
    return null;
  }

  const current = calculateTotals(currentEntries);
  const previous = calculateTotals(previousEntries);
  const currentMix = new Map(calculateMix(currentEntries).map((slice) => [slice.key, slice.minutes]));
  const previousMix = new Map(calculateMix(previousEntries).map((slice) => [slice.key, slice.minutes]));
  let biggestGrowth: WrappedYearComparison["biggestGrowth"] = null;
  for (const series of WRAPPED_SERIES) {
    const delta = (currentMix.get(series.key) ?? 0) - (previousMix.get(series.key) ?? 0);
    if (delta > 0 && (!biggestGrowth || delta > biggestGrowth.minutesDelta)) {
      biggestGrowth = { key: series.key, label: series.label, minutesDelta: delta };
    }
  }

  return {
    previousYear,
    previousMinutes: previous.minutes,
    previousSessions: previous.sessions,
    minutesDelta: current.minutes - previous.minutes,
    minutesDeltaPercent: previous.minutes > 0
      ? Math.round(((current.minutes - previous.minutes) / previous.minutes) * 100)
      : null,
    sessionsDelta: current.sessions - previous.sessions,
    biggestGrowth,
  };
};

const PERSONAS: Record<WrappedPersonaKey, Omit<WrappedPersona, "key">> = {
  "music-lover": {
    seriesKey: "music",
    title: "The Music Lover",
    tagline: "Your year had a soundtrack, and you knew every word.",
    accent: "music",
    icon: "headphones",
  },
  "binge-captain": {
    seriesKey: "tv",
    title: "The Binge Captain",
    tagline: "\"Just one more episode\" was never just one more episode.",
    accent: "tv",
    icon: "tv-2",
  },
  "box-set-boss": {
    seriesKey: "tv",
    title: "The Box Set Boss",
    tagline: "Season after season, you stuck with your shows.",
    accent: "tv",
    icon: "sofa",
  },
  "film-buff": {
    seriesKey: "movie",
    title: "The Film Buff",
    tagline: "Lights down, phone away. The big picture was your happy place.",
    accent: "movie",
    icon: "clapperboard",
  },
  "controller-champion": {
    seriesKey: "game",
    title: "The Controller Champion",
    tagline: "Respawned, levelled up, and kept pressing start.",
    accent: "game",
    icon: "gamepad-2",
  },
  "tabletop-tactician": {
    seriesKey: "boardgame",
    title: "The Tabletop Tactician",
    tagline: "Dice rolled, meeples placed, friendships tested.",
    accent: "boardgame",
    icon: "dices",
  },
  unstoppable: {
    seriesKey: null,
    title: "The Unstoppable",
    tagline: "Day after day after day. Consistency is your superpower.",
    accent: "boardgame",
    icon: "flame",
  },
  "marathon-gamer": {
    seriesKey: "game",
    title: "The Marathon Gamer",
    tagline: "Snacks ready, schedule cleared, just one more level.",
    accent: "game",
    icon: "joystick",
  },
  explorer: {
    seriesKey: null,
    title: "The Explorer",
    tagline: "Always curious, always finding something new.",
    accent: "game",
    icon: "compass",
  },
  "comfort-watcher": {
    seriesKey: "movie",
    title: "The Comfort Watcher",
    tagline: "Why risk a new favourite when the old ones are this good?",
    accent: "movie",
    icon: "popcorn",
  },
  "weekend-warrior": {
    seriesKey: null,
    title: "The Weekend Warrior",
    tagline: "Monday to Friday was just the warm-up.",
    accent: "tv",
    icon: "calendar-check",
  },
  "all-rounder": {
    seriesKey: null,
    title: "The All-Rounder",
    tagline: "A little bit of everything, and a lot of fun.",
    accent: "boardgame",
    icon: "sparkles",
  },
  "main-character": {
    seriesKey: null,
    title: "The Main Character",
    tagline: "It was your year, and you lived it your way.",
    accent: "music",
    icon: "crown",
  },
  wildcard: {
    seriesKey: null,
    title: "The Wildcard",
    tagline: "Impossible to pin down, and that's half the fun.",
    accent: "movie",
    icon: "shuffle",
  },
};

export const buildPersonaInput = (
  entries: ActivityEntryWithMedia[],
  previouslyLoggedItemIds: ReadonlySet<string>,
): WrappedPersonaInput => {
  const firsts = calculateFirsts(entries, previouslyLoggedItemIds);
  const distinctItems = firsts.newCount + firsts.returningCount;
  return {
    mix: calculateMix(entries),
    longestStreakDays: longestStreak(entries)?.days ?? 0,
    biggestBingeEpisodes: calculateTvHighlights(entries)?.biggestBinge?.episodes ?? 0,
    newItemShare: distinctItems >= 5 ? firsts.newCount / distinctItems : null,
    favouriteWeekday: calculateRhythm(entries).favouriteWeekday?.weekday ?? null,
    movieRewatches: calculateMovieHighlights(entries)?.rewatches.length ?? 0,
    longestGameSessionMinutes: calculateGameHighlights(entries)?.longestSession?.minutes ?? 0,
  };
};

// Every title the year qualifies for, strongest first. Music is a soundtrack rather than a competitor: it is left out
// of the type shares and only wins when nothing else was logged. Two always-eligible fallbacks guarantee a non-repeat.
export const personaCandidates = (input: WrappedPersonaInput): WrappedPersonaKey[] => {
  const screen = input.mix.filter((slice) => slice.key !== "music");
  if (screen.length === 0) {
    return ["music-lover", "main-character", "wildcard"];
  }

  const totalMinutes = screen.reduce((sum, slice) => sum + slice.minutes, 0);
  const totalSessions = screen.reduce((sum, slice) => sum + slice.sessions, 0);
  const shareOf = (key: WrappedSeriesKey): number => {
    const slice = screen.find((item) => item.key === key);
    if (!slice) {
      return 0;
    }
    return totalMinutes > 0 ? slice.minutes / totalMinutes : slice.sessions / Math.max(totalSessions, 1);
  };

  const candidates: WrappedPersonaKey[] = [];
  if (shareOf("tv") >= 0.5) {
    candidates.push(...(input.biggestBingeEpisodes >= 5 ? ["binge-captain" as const] : []), "box-set-boss");
  }
  if (shareOf("movie") >= 0.5) {
    candidates.push("film-buff");
  }
  if (shareOf("game") >= 0.5) {
    candidates.push("controller-champion");
  }
  if (shareOf("boardgame") >= 0.5) {
    candidates.push("tabletop-tactician");
  }
  if (input.longestStreakDays >= 30) {
    candidates.push("unstoppable");
  }
  if (input.longestGameSessionMinutes >= 240) {
    candidates.push("marathon-gamer");
  }
  if (input.newItemShare !== null && input.newItemShare >= 0.6) {
    candidates.push("explorer");
  }
  if (input.movieRewatches >= 1) {
    candidates.push("comfort-watcher");
  }
  if (input.favouriteWeekday !== null && input.favouriteWeekday >= 5) {
    candidates.push("weekend-warrior");
  }
  if (WRAPPED_SERIES.filter((series) => series.key !== "music" && shareOf(series.key) >= 0.15).length >= 3) {
    candidates.push("all-rounder");
  }
  candidates.push("main-character", "wildcard");
  return candidates;
};

export const choosePersona = (
  input: WrappedPersonaInput,
  previousYearKey: WrappedPersonaKey | null = null,
): WrappedPersona => {
  const key = personaCandidates(input).find((candidate) => candidate !== previousYearKey) ?? "main-character";
  return { key, ...PERSONAS[key] };
};

const TASTE_ORDER: WrappedSeriesKey[] = ["music", "tv", "movie", "game", "boardgame"];

// Lead genre per media type (music first, as the year's soundtrack), plus the most-played item as a fallback.
export const calculateTypeTastes = (
  entries: ActivityEntryWithMedia[],
  itemGenres: WrappedItemGenreMap,
): WrappedTypeTaste[] =>
  TASTE_ORDER.flatMap((key) => {
    const typeEntries = entriesForSeries(entries, key);
    if (typeEntries.length === 0) {
      return [];
    }
    const topItem = rankItems(typeEntries, 1, "sessions")[0];
    return [{
      key,
      genre: calculateLeadGenre(typeEntries, itemGenres)?.name ?? null,
      topItem: topItem ? { title: topItem.item.title, plays: topItem.sessions } : null,
    }];
  });
