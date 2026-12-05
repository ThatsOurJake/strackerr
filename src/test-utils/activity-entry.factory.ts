import { MediaType } from "@prisma/client";
import type { ActivityEntryWithMedia } from "../modules/activity/activity.service";

export interface ActivityEntryOverrides {
  userId?: string;
  mediaItemId?: string;
  loggedAt?: Date;
  duration?: number | null;
  platform?: string | null;
  playerCount?: number | null;
  won?: boolean | null;
  excludeFromStats?: boolean;
  title?: string;
  imageUrl?: string | null;
  parentImageUrl?: string | null;
  parentId?: string;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  parentTitle?: string;
  year?: number | null;
}

export const createActivityEntry = (
  id: string,
  type: MediaType,
  overrides: ActivityEntryOverrides = {},
): ActivityEntryWithMedia => {
  const loggedAt = overrides.loggedAt ?? new Date(2026, 7, 24, 12);
  const mediaItemId = overrides.mediaItemId ?? `media-${id}`;
  const parent = overrides.parentTitle ? {
    id: overrides.parentId ?? `parent-${id}`,
    type: MediaType.TV_SHOW,
    title: overrides.parentTitle,
    sortTitle: overrides.parentTitle.toLowerCase(),
    isSkeleton: false,
    createdByUserId: overrides.userId ?? "user-1",
    parentId: null,
    seasonNumber: null,
    episodeNumber: null,
    description: null,
    imageUrl: overrides.parentImageUrl ?? null,
    imageSourceUrl: null,
    year: null,
    duration: null,
    mainGenre: null,
    createdAt: loggedAt,
    updatedAt: loggedAt,
  } : null;

  return {
    id,
    userId: overrides.userId ?? "user-1",
    mediaItemId,
    loggedAt,
    duration: overrides.duration ?? null,
    description: null,
    platform: overrides.platform ?? null,
    playerCount: overrides.playerCount ?? null,
    won: overrides.won ?? null,
    excludeFromStats: overrides.excludeFromStats ?? false,
    source: "MANUAL",
    createdAt: loggedAt,
    mediaItem: {
      id: mediaItemId,
      type,
      title: overrides.title ?? `Title ${id}`,
      sortTitle: `title ${id}`,
      isSkeleton: false,
      createdByUserId: overrides.userId ?? "user-1",
      parentId: parent?.id ?? null,
      seasonNumber: overrides.seasonNumber ?? null,
      episodeNumber: overrides.episodeNumber ?? null,
      description: null,
      imageUrl: overrides.imageUrl ?? null,
      imageSourceUrl: null,
      year: overrides.year ?? null,
      duration: null,
      mainGenre: null,
      createdAt: loggedAt,
      updatedAt: loggedAt,
      parent,
    },
  };
};
