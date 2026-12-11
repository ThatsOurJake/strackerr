import { MediaType } from "@prisma/client";
import {
  CollectionFilters,
  CollectionMediaType,
  CollectionPage,
  MediaDetail,
} from "../modules/collection/collection.service";
import { countTvRewatches } from "../modules/media/tv-rewatch.calculations";
import {
  genresForProviderTag,
  pickDisplayGenres,
  type ResolvedItemGenres,
  resolveItemGenres,
} from "../modules/stats/genre-vocabulary";
import { seriesKeyForType } from "../modules/stats/wrapped.calculations";
import { formatDuration, mediaTypeDetails } from "./activity-view-model";

const TYPE_FILTERS: Array<{ type?: CollectionMediaType; label: string; slug?: string }> = [
  { label: "All" },
  { type: MediaType.MOVIE, label: "Movies", slug: "movie" },
  { type: MediaType.TV_SHOW, label: "TV shows", slug: "tv" },
  { type: MediaType.GAME, label: "Games", slug: "game" },
  { type: MediaType.BOARD_GAME, label: "Board games", slug: "board-game" },
  { type: MediaType.MUSIC_TRACK, label: "Music", slug: "music" },
];

export const typeFromSlug = (slug?: string): CollectionMediaType | undefined =>
  TYPE_FILTERS.find((filter) => filter.slug === slug)?.type;

const queryUrl = (
  base: string,
  filters: CollectionFilters,
  overrides: Partial<CollectionFilters> = {},
): string => {
  const values = { ...filters, ...overrides };
  const parameters = new URLSearchParams();
  const typeFilter = TYPE_FILTERS.find((filter) => filter.type === values.type);
  if (typeFilter?.slug) {
    parameters.set("type", typeFilter.slug);
  }
  if (values.unidentified) {
    parameters.set("filter", "unidentified");
  }
  if (values.letter) {
    parameters.set("letter", values.letter);
  }
  if (values.page && values.page > 1) {
    parameters.set("page", String(values.page));
  }
  const query = parameters.toString();
  return query ? `${base}?${query}` : base;
};

export const toCollectionViewModel = (page: CollectionPage, filters: CollectionFilters) => ({
  typeFilters: TYPE_FILTERS.map((filter) => {
    const nextFilters = { ...filters, type: filter.type, page: 1 };
    return {
      ...filter,
      active: filter.type === filters.type,
      url: queryUrl("/collection", nextFilters),
      partialUrl: queryUrl("/collection/partial", nextFilters),
    };
  }),
  unidentified: {
    active: filters.unidentified,
    url: queryUrl("/collection", filters, { unidentified: !filters.unidentified, page: 1 }),
    partialUrl: queryUrl("/collection/partial", filters, { unidentified: !filters.unidentified, page: 1 }),
  },
  letters: ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((letter) => ({
    label: letter,
    active: filters.letter === letter,
    enabled: page.availableLetters.has(letter),
    url: queryUrl("/collection", filters, { letter, page: 1 }),
    partialUrl: queryUrl("/collection/partial", filters, { letter, page: 1 }),
  })),
  clearLetterUrl: queryUrl("/collection", filters, { letter: undefined, page: 1 }),
  clearLetterPartialUrl: queryUrl("/collection/partial", filters, { letter: undefined, page: 1 }),
  items: page.items.map((item) => {
    const details = mediaTypeDetails(item.type);
    return {
      ...item,
      ...details,
      detailUrl: `/items/${item.id}`,
      identifyUrl: item.isSkeleton
        ? `/collection/${details.path}/${item.id}/identify`
        : null,
    };
  }),
  hasItems: page.items.length > 0,
  totalItems: page.totalItems,
  page: page.page,
  totalPages: page.totalPages,
  previous: page.page > 1 ? {
    url: queryUrl("/collection", filters, { page: page.page - 1 }),
    partialUrl: queryUrl("/collection/partial", filters, { page: page.page - 1 }),
  } : null,
  next: page.page < page.totalPages ? {
    url: queryUrl("/collection", filters, { page: page.page + 1 }),
    partialUrl: queryUrl("/collection/partial", filters, { page: page.page + 1 }),
  } : null,
});

const formatDate = (date: Date): string => date.toLocaleDateString("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const genreLinks = (item: MediaDetail) =>
  (item.mediaTags ?? []).map((mediaTag) => ({
    label: mediaTag.tag.displayName,
    isGenre: mediaTag.isGenre,
    genreRank: mediaTag.genreRank,
    source: mediaTag.source,
  }));

const itemGenres = (item: MediaDetail, userMainGenre: string | null = item.mainGenre): ResolvedItemGenres =>
  resolveItemGenres(genreLinks(item), seriesKeyForType(item.type), userMainGenre);

const mapSeasons = (seasons: Map<number, Array<MediaDetail["episodes"][number]>>) => {
  const seasonsArray = Array.from(seasons.entries());

  return seasonsArray.map(([seasonNumber, episodes]) => {
    const mappedEpisodes = episodes.map((episode) => {
      const totalMinutes = episode.logEntries.reduce(
        (total: number, entry) => total + (entry.duration ?? 0),
        0,
      );
      const watches = [...episode.logEntries]
        .sort((left, right) => right.loggedAt.getTime() - left.loggedAt.getTime())
        .map((entry) => ({
          id: entry.id,
          date: formatDate(entry.loggedAt),
          dateTime: entry.loggedAt.toISOString(),
          durationLabel: entry.duration === null ? null : formatDuration(entry.duration),
        }));
      return {
        ...episode,
        watchCount: episode.logEntries.length,
        watchCountLabel: `${watches.length} ${watches.length === 1 ? "watch" : "watches"}`,
        watched: episode.logEntries.length > 0,
        latestWatch: watches[0] ?? null,
        recentWatches: watches.slice(0, 3),
        olderWatches: watches.slice(3),
        totalDuration: formatDuration(totalMinutes),
      };
    });

    return {
      seasonNumber,
      episodes: mappedEpisodes,
      episodesWatched: mappedEpisodes.filter(x => x.watched).length,
    }
  });
};

export const toMediaDetailViewModel = (item: MediaDetail) => {
  const details = mediaTypeDetails(item.type);
  const directDuration = item.logEntries.reduce((total, entry) => total + (entry.duration ?? 0), 0);
  const sessions = item.logEntries.map((entry) => ({
    ...entry,
    date: formatDate(entry.loggedAt),
    durationLabel: entry.duration === null ? null : formatDuration(entry.duration),
    outcome: entry.won === null ? null : entry.won ? "Won" : "Lost",
  }));
  const latestSessionDescription = sessions.find(
    (entry) => Boolean(entry.description?.trim()),
  )?.description ?? null;
  const seasons = new Map<number, Array<MediaDetail["episodes"][number]>>();

  for (const episode of item.episodes) {
    const seasonNumber = episode.seasonNumber ?? 0;
    seasons.set(seasonNumber, [...(seasons.get(seasonNumber) ?? []), episode]);
  }

  const episodeDuration = item.episodes.reduce(
    (total, episode) => total + episode.logEntries.reduce(
      (episodeTotal, entry) => episodeTotal + (entry.duration ?? 0),
      0,
    ),
    0,
  );

  return {
    ...item,
    ...details,
    title: item.title,
    itemUrl: `/items/${item.id}`,
    editUrl: `/items/${item.id}/edit`,
    genres: pickDisplayGenres(itemGenres(item), item.id),
    identifyUrl: item.isSkeleton ? `/collection/${details.path}/${item.id}/identify` : null,
    refetchUrl: !item.isSkeleton && Array.isArray(item.externalIds) && item.externalIds.length > 0
      ? `/collection/${details.path}/${item.id}/identify/refetch`
      : null,
    artist: item.type === MediaType.MUSIC_TRACK
      ? item.description ?? latestSessionDescription
      : null,
    description: item.type === MediaType.MUSIC_TRACK ? null : item.description,
    totalCount: item.logEntries.length,
    totalDuration: formatDuration(directDuration),
    sessions,
    hasSessions: sessions.length > 0,
    episodesWatched: item.episodes.filter((episode) => episode.logEntries.length > 0).length,
    unassignedPlayCount: item.type === MediaType.TV_SHOW ? item.logEntries.length : 0,
    assignEpisodesUrl: item.type === MediaType.TV_SHOW && item.logEntries.length > 0
      ? `/items/${item.id}/assign-episodes`
      : null,
    rewatchCount: countTvRewatches(item.episodes),
    episodeDuration: formatDuration(episodeDuration + directDuration),
    seasons: mapSeasons(seasons),
  };
};

type TagRow = {
  id: string;
  label: string;
  sourceLabel: string;
  mapsTo: string | null;
  selected: boolean;
};

// Provider genres, provider keywords, and manual tags are listed separately; provider rows show which canonical
// genres they feed (keywords only when promoted, e.g. "lgbt" feeds LGBTQ+), so it is clear what Wrapped counts.
const buildTagGroups = (item: MediaDetail, selectedTagRemovals: ReadonlySet<string>) => {
  const series = seriesKeyForType(item.type);
  const groups: Record<"genres" | "keywords" | "manual", TagRow[]> = { genres: [], keywords: [], manual: [] };
  for (const mediaTag of item.mediaTags ?? []) {
    const isManual = mediaTag.source === "MANUAL";
    const mapped = isManual ? [] : genresForProviderTag(mediaTag.tag.displayName, mediaTag.isGenre, series);
    const row = {
      id: mediaTag.tagId,
      label: mediaTag.tag.displayName,
      sourceLabel: isManual ? "Manual" : `Provider (${mediaTag.providerNamespace})`,
      mapsTo: mapped.length > 0 ? mapped.join(", ") : null,
      selected: selectedTagRemovals.has(mediaTag.tagId),
    };
    groups[isManual ? "manual" : mediaTag.isGenre ? "genres" : "keywords"].push(row);
  }
  return [
    { key: "genres", title: "Provider genres", rows: groups.genres },
    { key: "keywords", title: "Provider keywords", rows: groups.keywords },
    { key: "manual", title: "Manual tags", rows: groups.manual },
  ].filter((group) => group.rows.length > 0);
};

export const toItemEditViewModel = (
  item: MediaDetail,
  values?: {
    title?: string;
    description?: string;
    removeLogEntryIds?: string[];
    removeTagIds?: string[];
    addTags?: string;
    aliases?: Array<{ rowKey: string; id?: string; providerNamespace: string; externalId: string; remove: boolean }>;
    mainGenre?: string | null;
  },
) => {
  const details = mediaTypeDetails(item.type);
  const canonicalIdentity = item.externalIds?.[0] ?? null;
  const historyRows = [
    ...item.logEntries.map((entry) => ({
      id: entry.id,
      date: formatDate(entry.loggedAt),
      durationLabel: entry.duration === null ? "No duration" : formatDuration(entry.duration),
      sourceLabel: item.title,
      loggedAt: entry.loggedAt,
    })),
    ...item.episodes.flatMap((episode) =>
      episode.logEntries.map((entry) => ({
        id: entry.id,
        date: formatDate(entry.loggedAt),
        durationLabel: entry.duration === null ? "No duration" : formatDuration(entry.duration),
        sourceLabel: `S${episode.seasonNumber ?? 0}E${episode.episodeNumber ?? 0} - ${episode.title}`,
        loggedAt: entry.loggedAt,
      })),
    ),
  ].sort((left, right) => right.loggedAt.getTime() - left.loggedAt.getTime());

  const selectedRemovals = new Set(values?.removeLogEntryIds ?? []);
  const selectedTagRemovals = new Set(values?.removeTagIds ?? []);
  const genres = itemGenres(item, values?.mainGenre === undefined ? item.mainGenre : values.mainGenre);
  const aliases = values?.aliases ?? item.externalAliases.map((alias) => ({
    rowKey: alias.id,
    id: alias.id,
    providerNamespace: alias.providerNamespace,
    externalId: alias.externalId,
    remove: false,
  }));

  return {
    ...item,
    ...details,
    itemUrl: `/items/${item.id}`,
    saveUrl: `/items/${item.id}/edit`,
    mergeUrl: `/items/${item.id}/merge`,
    convertUrl: item.type === MediaType.MOVIE ? `/items/${item.id}/convert` : null,
    deleteUrl: `/items/${item.id}/delete`,
    cancelUrl: `/items/${item.id}`,
    itemId: item.id,
    itemTitle: item.title,
    hasCanonicalIdentity: Boolean(canonicalIdentity),
    canonicalIdentityProvider: canonicalIdentity?.provider ?? null,
    canonicalIdentityExternalId: canonicalIdentity?.externalId ?? null,
    titleValue: values?.title ?? item.title,
    descriptionValue: values?.description ?? item.description ?? "",
    historyRows: historyRows.map((row) => ({
      ...row,
      selected: selectedRemovals.has(row.id),
    })),
    hasHistoryRows: historyRows.length > 0,
    aliases,
    hasAliases: aliases.length > 0,
    addTagsValue: values?.addTags ?? "",
    tagGroups: buildTagGroups(item, selectedTagRemovals),
    genres: genres.all,
    providerMainGenre: genres.providerMain,
    userPickedMainGenre: genres.mainSource === "user",
    hasTags: (item.mediaTags ?? []).length > 0,
    selectedHistoryCount: [...selectedRemovals].length,
    selectedTagRemovalCount: [...selectedTagRemovals].length,
    selectedAliasRemovalCount: aliases.filter((alias) => alias.remove).length,
  };
};

export const toItemMergeViewModel = (
  source: MediaDetail,
  candidates: Array<{ id: string; title: string; year: number | null }>,
  options: {
    query?: string;
    target?: MediaDetail;
    sourceFields?: string[];
    error?: string;
  } = {},
) => {
  const sourceFields = new Set(options.sourceFields ?? []);
  const target = options.target;
  const activityCount = (item: MediaDetail): number =>
    item.logEntries.length + item.episodes.reduce(
      (total, episode) => total + episode.logEntries.length,
      0,
    );
  const fieldRows = target ? [
    { key: "title", label: "Title", sourceValue: source.title, targetValue: target.title },
    { key: "description", label: "Description", sourceValue: source.description || "None", targetValue: target.description || "None" },
    { key: "year", label: "Year", sourceValue: source.year ? String(source.year) : "None", targetValue: target.year ? String(target.year) : "None" },
    { key: "duration", label: "Duration", sourceValue: source.duration ? formatDuration(source.duration) : "None", targetValue: target.duration ? formatDuration(target.duration) : "None" },
    { key: "artwork", label: "Artwork", sourceValue: source.imageSourceUrl || source.imageUrl || "None", targetValue: target.imageSourceUrl || target.imageUrl || "None" },
    { key: "isSkeleton", label: "Identification state", sourceValue: source.isSkeleton ? "Unidentified" : "Identified", targetValue: target.isSkeleton ? "Unidentified" : "Identified" },
  ].map((field) => ({
    ...field,
    sourceSelected: sourceFields.has(field.key),
    targetSelected: !sourceFields.has(field.key),
  })) : [];

  return {
    source,
    sourceTitle: source.title,
    sourceItemId: source.id,
    searchUrl: `/items/${source.id}/merge`,
    mergeUrl: `/items/${source.id}/merge`,
    cancelUrl: `/items/${source.id}/edit`,
    query: options.query ?? "",
    candidates: candidates.map((candidate) => ({
      ...candidate,
      selectUrl: `/items/${source.id}/merge?targetId=${encodeURIComponent(candidate.id)}`,
      yearLabel: candidate.year ? String(candidate.year) : null,
    })),
    hasCandidates: candidates.length > 0,
    target,
    hasTarget: Boolean(target),
    targetTitle: target?.title ?? "",
    targetItemId: target?.id ?? "",
    targetLogCount: target ? activityCount(target) : 0,
    sourceLogCount: activityCount(source),
    sourceEpisodeCount: source.episodes.length,
    targetEpisodeCount: target?.episodes.length ?? 0,
    fieldRows,
    error: options.error,
  };
};

export const toConvertToTvShowViewModel = (item: MediaDetail, error?: string) => ({
  itemTitle: item.title,
  playCount: item.logEntries.length,
  hasProviderIdentity: (item.externalIds ?? []).length > 0,
  convertUrl: `/items/${item.id}/convert`,
  cancelUrl: `/items/${item.id}/edit`,
  error,
});

export const toAssignEpisodesViewModel = (
  item: MediaDetail,
  options: {
    error?: string;
    selections?: Record<string, { target: string; season: string; episode: string }>;
  } = {},
) => {
  const episodeOptions = item.episodes.map((episode) => ({
    id: episode.id,
    label: `S${episode.seasonNumber ?? 0}E${episode.episodeNumber ?? 0} · ${episode.title}${episode.duration ? ` (${formatDuration(episode.duration)})` : ""}`,
  }));
  const plays = [...item.logEntries]
    .sort((left, right) => left.loggedAt.getTime() - right.loggedAt.getTime())
    .map((entry) => {
      const selection = options.selections?.[entry.id];
      const target = selection?.target ?? "";
      return {
        id: entry.id,
        date: formatDate(entry.loggedAt),
        dateTime: entry.loggedAt.toISOString(),
        durationLabel: entry.duration === null ? "No duration" : formatDuration(entry.duration),
        description: entry.description,
        manualSelected: target === "manual",
        seasonValue: selection?.season ?? "",
        episodeValue: selection?.episode ?? "",
        episodeOptions: episodeOptions.map((option) => ({ ...option, selected: option.id === target })),
      };
    });

  return {
    itemTitle: item.title,
    plays,
    hasPlays: plays.length > 0,
    hasEpisodes: episodeOptions.length > 0,
    isSkeleton: item.isSkeleton,
    assignUrl: `/items/${item.id}/assign-episodes`,
    cancelUrl: `/items/${item.id}`,
    error: options.error,
  };
};
