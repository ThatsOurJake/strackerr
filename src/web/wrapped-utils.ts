import { MediaType } from "@prisma/client";
import type { WrappedItemRef, WrappedRankedItem, WrappedSeriesKey } from "../modules/stats/wrapped.calculations";
import { formatDuration, mediaTypeDetails } from "./activity-view-model";
import { accentClasses } from "./wrapped-theme";

export const SERIES_ICONS: Record<WrappedSeriesKey, string> = {
  movie: "film",
  tv: "tv-2",
  game: "gamepad-2",
  boardgame: "dice-5",
  music: "music",
};

const PORTRAIT_TYPES = new Set<MediaType>([MediaType.MOVIE, MediaType.TV_SHOW, MediaType.TV_EPISODE]);

export const formatDate = (date: Date, withYear = false): string =>
  date.toLocaleDateString("en-GB", {
    weekday: withYear ? undefined : "long",
    day: "numeric",
    month: "long",
    year: withYear ? "numeric" : undefined,
  });

export const formatShortDate = (date: Date): string =>
  date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export const plural = (count: number, singular: string, pluralForm = `${singular}s`): string =>
  `${count.toLocaleString("en-GB")} ${count === 1 ? singular : pluralForm}`;

export const percentOf = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export const toItemView = (item: WrappedItemRef) => {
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

export const toRankedView = (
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
