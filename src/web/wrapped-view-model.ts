import { MediaType } from "@prisma/client";
import {
  WRAPPED_SERIES,
  type WrappedItemRef,
  type WrappedMixSlice,
  type WrappedRankedItem,
  type WrappedSeriesKey,
} from "../modules/stats/wrapped.calculations";
import type { WrappedSummary, WrappedYearOverview } from "../modules/stats/wrapped.service";
import { genreIcon } from "../modules/stats/genre-vocabulary";
import { seededRandom, seededShuffle } from "../modules/stats/seeded-random";
import { formatDuration, mediaTypeDetails } from "./activity-view-model";

export interface AccentClasses {
  block: string;
  text: string;
  fill: string;
  border: string;
  fallback: string;
  badge: string;
}

// Full class strings live here (not interpolated in templates) so Tailwind's content scan generates them.
const ACCENT_CLASSES: Record<WrappedSeriesKey, AccentClasses> = {
  movie: {
    block: "bg-type-movie text-black",
    text: "text-type-movie",
    fill: "bg-type-movie",
    border: "border-type-movie",
    fallback: "bg-type-movie/20 text-type-movie",
    badge: "border-type-movie/40 bg-type-movie/15 text-type-movie",
  },
  tv: {
    block: "bg-type-tv text-black",
    text: "text-type-tv",
    fill: "bg-type-tv",
    border: "border-type-tv",
    fallback: "bg-type-tv/20 text-type-tv",
    badge: "border-type-tv/40 bg-type-tv/15 text-type-tv",
  },
  game: {
    block: "bg-type-game text-black",
    text: "text-type-game",
    fill: "bg-type-game",
    border: "border-type-game",
    fallback: "bg-type-game/20 text-type-game",
    badge: "border-type-game/40 bg-type-game/15 text-type-game",
  },
  boardgame: {
    block: "bg-type-boardgame text-black",
    text: "text-type-boardgame",
    fill: "bg-type-boardgame",
    border: "border-type-boardgame",
    fallback: "bg-type-boardgame/20 text-type-boardgame",
    badge: "border-type-boardgame/40 bg-type-boardgame/15 text-type-boardgame",
  },
  music: {
    block: "bg-type-music text-black",
    text: "text-type-music",
    fill: "bg-type-music",
    border: "border-type-music",
    fallback: "bg-type-music/20 text-type-music",
    badge: "border-type-music/40 bg-type-music/15 text-type-music",
  },
};

const ACCENT_KEYS: WrappedSeriesKey[] = ["movie", "tv", "game", "boardgame", "music"];

const SERIES_ICONS: Record<WrappedSeriesKey, string> = {
  movie: "film",
  tv: "tv-2",
  game: "gamepad-2",
  boardgame: "dice-5",
  music: "music",
};

const PORTRAIT_TYPES = new Set<MediaType>([MediaType.MOVIE, MediaType.TV_SHOW, MediaType.TV_EPISODE]);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const LOTR_EXTENDED_TRILOGY_MINUTES = 686;

const accentClasses = (accent: string): AccentClasses =>
  ACCENT_CLASSES[accent as WrappedSeriesKey] ?? ACCENT_CLASSES.movie;

export type WrappedShapeKind = "circle" | "ring" | "square" | "arch" | "pill" | "squiggle" | "dots";

export interface WrappedShape {
  kind: WrappedShapeKind;
  className: string;
  style: string;
  // Rotated bounding box in em, relative to the cluster; used to guarantee shapes never overlap.
  bounds: { left: number; top: number; right: number; bottom: number };
}

export interface WrappedShapeCluster {
  position: string;
  shapes: WrappedShape[];
}

export interface WrappedTheme {
  hero: AccentClasses;
  highlight: AccentClasses;
  outro: AccentClasses;
  heroCluster: WrappedShapeCluster;
  outroCluster: WrappedShapeCluster;
}

const shuffle = seededShuffle;

const pick = <T>(items: readonly T[], random: () => number): T => items[Math.floor(random() * items.length)];

// Shapes live in a 14em x 9em frame pinned to the block's top-right corner. They may bleed past the top and right
// edges (cropped by the block) but never past the left or bottom, which keeps them clear of the copy.
export const SHAPE_FRAME = { width: 14, height: 9 } as const;

type ShapeRole = "big" | "medium" | "small" | "line";

interface CompositionSlot {
  role: ShapeRole;
  x: number;
  y: number;
}

// Hand-composed layouts (slot centres in em); the theme picks one per block and fills its slots procedurally.
const COMPOSITIONS: CompositionSlot[][] = [
  [
    { role: "big", x: 12.5, y: 1.5 },
    { role: "medium", x: 6.5, y: 3 },
    { role: "line", x: 9.5, y: 7.2 },
    { role: "small", x: 3, y: 7 },
  ],
  [
    { role: "big", x: 11, y: 6 },
    { role: "medium", x: 12.5, y: 0.8 },
    { role: "line", x: 5, y: 2 },
    { role: "small", x: 6, y: 6.5 },
  ],
  [
    { role: "big", x: 14, y: 4 },
    { role: "medium", x: 7.5, y: 1.8 },
    { role: "small", x: 8.5, y: 6.5 },
    { role: "line", x: 3.2, y: 5.4 },
  ],
  [
    { role: "line", x: 10, y: 0.9 },
    { role: "big", x: 11.8, y: 5.9 },
    { role: "medium", x: 5, y: 4 },
    { role: "small", x: 7.5, y: 7.8 },
  ],
];

const ROLE_KINDS: Record<ShapeRole, WrappedShapeKind[]> = {
  big: ["circle", "ring", "arch", "square"],
  medium: ["circle", "ring", "square", "dots", "arch"],
  small: ["circle", "square", "ring"],
  line: ["squiggle", "squiggle", "pill"],
};

const RING_BORDERS: Record<ShapeRole, string> = {
  big: "border-[1.1em]",
  medium: "border-[0.55em]",
  small: "border-[0.35em]",
  line: "border-[0.35em]",
};

const shapeGeometry = (role: ShapeRole, kind: WrappedShapeKind, random: () => number) => {
  if (role === "line") {
    return { width: 5, height: kind === "pill" ? 1.8 : 2, rotate: Math.round(-10 + random() * 20) };
  }
  const size = role === "big" ? 6 : role === "medium" ? 3.2 : 1.6;
  if (kind === "arch") {
    return { width: size, height: size / 2, rotate: pick([0, 90, 180, 270], random) };
  }
  if (kind === "square") {
    return { width: size * 0.83, height: size * 0.83, rotate: Math.round(-12 + random() * 24) };
  }
  return { width: size, height: size, rotate: 0 };
};

const shapeClass = (role: ShapeRole, kind: WrappedShapeKind, colour: AccentClasses): string => {
  switch (kind) {
    case "ring":
      return `rounded-full ${RING_BORDERS[role]} ${colour.border}`;
    case "square":
      return `${role === "big" ? "rounded-2xl" : "rounded-lg"} ${colour.fill}`;
    case "arch":
      return `rounded-t-full ${colour.fill}`;
    case "squiggle":
    case "dots":
      return colour.text;
    default:
      return `rounded-full ${colour.fill}`;
  }
};

// Only bright accents are used (never black or the block's own colour), one colour per slot.
const buildShapeCluster = (
  random: () => number,
  composition: CompositionSlot[],
  colours: AccentClasses[],
): WrappedShapeCluster => {
  const slotColours = shuffle(colours, random);
  const shapes = composition.map((slot, index): WrappedShape => {
    const kind = pick(ROLE_KINDS[slot.role], random);
    const { width, height, rotate } = shapeGeometry(slot.role, kind, random);
    const radians = (rotate * Math.PI) / 180;
    const boxWidth = Math.abs(width * Math.cos(radians)) + Math.abs(height * Math.sin(radians));
    const boxHeight = Math.abs(width * Math.sin(radians)) + Math.abs(height * Math.cos(radians));
    return {
      kind,
      className: shapeClass(slot.role, kind, slotColours[index % slotColours.length]),
      style: `left: ${(slot.x - width / 2).toFixed(2)}em; top: ${(slot.y - height / 2).toFixed(2)}em; width: ${width.toFixed(2)}em; height: ${height.toFixed(2)}em; transform: rotate(${rotate}deg);`,
      bounds: {
        left: slot.x - boxWidth / 2,
        top: slot.y - boxHeight / 2,
        right: slot.x + boxWidth / 2,
        bottom: slot.y + boxHeight / 2,
      },
    };
  });
  return { position: "right-0 top-0", shapes };
};

export const buildWrappedTheme = (year: number): WrappedTheme => {
  const random = seededRandom(`strackerr-wrapped-${year}`);
  // The hero colour steps through the accents by year so neighbouring years never share a colour.
  const heroKey = ACCENT_KEYS[((year % ACCENT_KEYS.length) + ACCENT_KEYS.length) % ACCENT_KEYS.length];
  const palette = [heroKey, ...shuffle(ACCENT_KEYS.filter((key) => key !== heroKey), random)];
  const colour = (key: WrappedSeriesKey) => ACCENT_CLASSES[key];
  const [heroComposition, outroComposition] = shuffle(COMPOSITIONS, random);

  return {
    hero: colour(palette[0]),
    highlight: colour(palette[1]),
    outro: colour(palette[2]),
    heroCluster: buildShapeCluster(random, heroComposition, palette.slice(1).map(colour)),
    outroCluster: buildShapeCluster(
      random,
      outroComposition,
      palette.filter((key) => key !== palette[2]).map(colour),
    ),
  };
};

const formatDate = (date: Date, withYear = false): string =>
  date.toLocaleDateString("en-GB", {
    weekday: withYear ? undefined : "long",
    day: "numeric",
    month: "long",
    year: withYear ? "numeric" : undefined,
  });

const formatShortDate = (date: Date): string =>
  date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

const plural = (count: number, singular: string, pluralForm = `${singular}s`): string =>
  `${count.toLocaleString("en-GB")} ${count === 1 ? singular : pluralForm}`;

const toItemView = (item: WrappedItemRef) => {
  const details = mediaTypeDetails(item.type);
  const isPortrait = PORTRAIT_TYPES.has(item.type);
  return {
    title: item.title,
    imageUrl: item.imageUrl,
    label: details.label,
    icon: details.icon,
    accentClasses: accentClasses(details.accent),
    thumbClass: isPortrait ? "h-14 w-10" : "h-10 w-10",
    featureThumbClass: isPortrait ? "h-36 w-24" : "h-28 w-28",
    detailUrl: `/collection/${details.path}/${item.id}`,
  };
};

const toRankedView = (
  ranked: WrappedRankedItem,
  index: number,
  metric: "minutes" | "sessions" = "minutes",
  unit = "session",
) => ({
  ...toItemView(ranked.item),
  rank: index + 1,
  duration: formatDuration(ranked.minutes),
  sessionsLabel: plural(ranked.sessions, unit),
  metricLabel: metric === "minutes" ? formatDuration(ranked.minutes) : plural(ranked.sessions, unit),
});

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

const percentOf = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 100) : 0);

const funFact = (minutes: number): string => {
  const trilogies = Math.floor(minutes / LOTR_EXTENDED_TRILOGY_MINUTES);
  if (trilogies >= 2) {
    return `That's enough time to watch the extended Lord of the Rings trilogy ${trilogies} times back to back.`;
  }
  const days = minutes / (24 * 60);
  if (days >= 1) {
    return `That's ${days.toFixed(1)} full days of pure, uninterrupted entertainment.`;
  }
  return "Every minute counted, and every minute was yours.";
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

interface WrappedStat {
  label: string;
  value: string;
}

interface WrappedTypeBlock {
  key: WrappedSeriesKey;
  kicker: string;
  headline: string;
  accentClasses: AccentClasses;
  icon: string;
  stats: WrappedStat[];
  callout: { icon: string; title: string; text: string } | null;
  listTitle: string;
  items: Array<ReturnType<typeof toRankedView>>;
  rewatches?: Array<{ title: string; count: number; detailUrl: string }>;
}

const buildTypeBlocks = (summary: WrappedSummary): WrappedTypeBlock[] => {
  const { tv, movies, games, boardGames, music } = summary.highlights;
  const blocks: WrappedTypeBlock[] = [];

  if (tv) {
    blocks.push({
      key: "tv",
      kicker: "Your year in TV",
      headline: `${plural(tv.episodes, "episode")} across ${plural(tv.shows, "show")}`,
      accentClasses: accentClasses("tv"),
      icon: "tv-2",
      stats: [
        { label: "Watched", value: formatDuration(tv.minutes) },
        { label: "Episodes", value: tv.episodes.toLocaleString("en-GB") },
        { label: "Shows", value: tv.shows.toLocaleString("en-GB") },
        ...(tv.rewatches.length > 0 ? [{
          label: "Whole-show rewatches",
          value: tv.rewatches.reduce((total, show) => total + show.count, 0).toLocaleString("en-GB"),
        }] : []),
      ],
      callout: tv.biggestBinge
        ? {
          icon: "flame",
          title: "Biggest binge",
          text: `${plural(tv.biggestBinge.episodes, "episode")} of ${tv.biggestBinge.item.title} on ${formatDate(tv.biggestBinge.date)}.`,
        }
        : null,
      listTitle: "Top shows",
      items: tv.topShows.map((item, index) => toRankedView(item, index)),
      rewatches: tv.rewatches.map((show) => ({
        title: show.title,
        count: show.count,
        detailUrl: `/items/${show.id}`,
      })),
    });
  }

  if (movies) {
    const extras: WrappedStat[] = [];
    if (movies.favouriteDecade) {
      extras.push({ label: "Favourite decade", value: `${movies.favouriteDecade.decade}s` });
    }
    if (movies.oldestMovie?.year) {
      extras.push({ label: "Oldest film", value: `${movies.oldestMovie.title} (${movies.oldestMovie.year})` });
    }
    const topRewatch = movies.rewatches[0];
    blocks.push({
      key: "movie",
      kicker: "Your year at the movies",
      headline: `${plural(movies.movies, "film")}, ${formatDuration(movies.minutes)} of cinema`,
      accentClasses: accentClasses("movie"),
      icon: "film",
      stats: [
        { label: "Watches", value: movies.watches.toLocaleString("en-GB") },
        { label: "Films", value: movies.movies.toLocaleString("en-GB") },
        ...extras,
      ],
      callout: topRewatch
        ? {
          icon: "repeat",
          title: "Couldn't get enough of",
          text: `${topRewatch.item.title}, watched ${topRewatch.sessions} times.`,
        }
        : null,
      listTitle: "Top films",
      items: movies.topMovies.map((item, index) => toRankedView(item, index)),
    });
  }

  if (games) {
    const topPlatform = games.platforms[0];
    blocks.push({
      key: "game",
      kicker: "Your year in games",
      headline: `${formatDuration(games.minutes)} across ${plural(games.games, "game")}`,
      accentClasses: accentClasses("game"),
      icon: "gamepad-2",
      stats: [
        { label: "Played", value: formatDuration(games.minutes) },
        { label: "Sessions", value: games.sessions.toLocaleString("en-GB") },
        ...(topPlatform ? [{ label: "Main platform", value: topPlatform.name }] : []),
      ],
      callout: games.longestSession
        ? {
          icon: "zap",
          title: "Longest session",
          text: `${formatDuration(games.longestSession.minutes)} of ${games.longestSession.item.title} on ${formatDate(games.longestSession.date)}.`,
        }
        : null,
      listTitle: "Top games",
      items: games.topGames.map((item, index) => toRankedView(item, index)),
    });
  }

  if (boardGames) {
    blocks.push({
      key: "boardgame",
      kicker: "Your year around the table",
      headline: `${plural(boardGames.plays, "play")} of ${plural(boardGames.games, "game")}`,
      accentClasses: accentClasses("boardgame"),
      icon: "dice-5",
      stats: [
        { label: "Plays", value: boardGames.plays.toLocaleString("en-GB") },
        ...(boardGames.winRate !== null ? [{ label: "Win rate", value: `${boardGames.winRate}%` }] : []),
        ...(boardGames.favouritePlayerCount
          ? [{ label: "Sweet spot", value: plural(boardGames.favouritePlayerCount.players, "player") }]
          : []),
      ],
      callout: boardGames.wins > 0
        ? {
          icon: "trophy",
          title: "Victories",
          text: `You claimed ${plural(boardGames.wins, "win")} this year. Gracious winner, we hope.`,
        }
        : null,
      listTitle: "Most played",
      items: boardGames.topGames.map((item, index) => toRankedView(item, index, "sessions", "play")),
    });
  }

  if (music) {
    const topTrack = music.topTracks[0];
    blocks.push({
      key: "music",
      kicker: "Your year in music",
      headline: `${plural(music.plays, "play")} of ${plural(music.tracks, "track")}`,
      accentClasses: accentClasses("music"),
      icon: "music",
      stats: [
        { label: "Plays", value: music.plays.toLocaleString("en-GB") },
        { label: "Tracks", value: music.tracks.toLocaleString("en-GB") },
        ...(music.minutes > 0 ? [{ label: "Listened", value: formatDuration(music.minutes) }] : []),
      ],
      callout: topTrack && topTrack.sessions > 1
        ? {
          icon: "repeat",
          title: "On repeat",
          text: `${topTrack.item.title}, played ${topTrack.sessions} times.`,
        }
        : null,
      listTitle: "Top tracks",
      items: music.topTracks.map((item, index) => toRankedView(item, index, "sessions", "play")),
    });
  }

  return blocks;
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
      funFact: funFact(totals.minutes),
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
