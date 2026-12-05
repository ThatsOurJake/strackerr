interface EpisodeWatches {
  seasonNumber: number | null;
  logEntries: readonly unknown[];
}

const regularSeasons = <T extends EpisodeWatches>(
  episodes: readonly T[],
): T[][] => {
  const seasons = new Map<number, T[]>();
  for (const episode of episodes) {
    if (episode.seasonNumber === null || episode.seasonNumber <= 0) {
      continue;
    }
    const season = seasons.get(episode.seasonNumber) ?? [];
    season.push(episode);
    seasons.set(episode.seasonNumber, season);
  }
  return [...seasons.values()];
};

const requiredEpisodes = (episodeCount: number): number =>
  Math.ceil(episodeCount * 0.75);

export const countTvRewatches = (
  episodes: readonly EpisodeWatches[],
): number => {
  const seasons = regularSeasons(episodes);
  if (seasons.length === 0) {
    return 0;
  }
  const viewings = seasons.map((season) => {
    const counts = season
      .map((episode) => episode.logEntries.length)
      .sort((a, b) => b - a);
    return counts[requiredEpisodes(season.length) - 1];
  });
  return Math.max(0, Math.min(...viewings) - 1);
};

export const tvRewatchCompletionDates = (
  episodes: readonly {
    seasonNumber: number | null;
    logEntries: readonly { loggedAt: Date }[];
  }[],
): Date[] => {
  const seasons = regularSeasons(episodes).map((season) =>
    season.map((episode) =>
      episode.logEntries
        .map((entry) => entry.loggedAt)
        .sort((a, b) => a.getTime() - b.getTime()),
    ),
  );
  const completions: Date[] = [];
  const rewatchCount = countTvRewatches(episodes);
  // Index 0 is the initial viewing; each later layer needs 75% of every season.
  for (let viewing = 1; viewing <= rewatchCount; viewing += 1) {
    const seasonDates = seasons.map((season) => {
      const dates = season
        .flatMap((watches) => (watches[viewing] ? [watches[viewing]] : []))
        .sort((a, b) => a.getTime() - b.getTime());
      return dates[requiredEpisodes(season.length) - 1];
    });
    completions.push(
      new Date(Math.max(...seasonDates.map((date) => date.getTime()))),
    );
  }
  return completions;
};
