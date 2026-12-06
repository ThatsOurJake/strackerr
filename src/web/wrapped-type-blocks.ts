import type { WrappedSeriesKey } from "../modules/stats/wrapped.calculations";
import type { WrappedSummary } from "../modules/stats/wrapped.service";
import { formatDuration } from "./activity-view-model";
import { type AccentClasses, accentClasses } from "./wrapped-theme";
import { formatDate, plural, toRankedView } from "./wrapped-utils";

interface WrappedStat {
  label: string;
  value: string;
}

export interface WrappedTypeBlock {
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

export const buildTypeBlocks = (summary: WrappedSummary): WrappedTypeBlock[] => {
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
