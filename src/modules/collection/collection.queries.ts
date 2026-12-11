import { BadRequestException, NotFoundException } from "@nestjs/common";
import { type MediaItem, MediaType, type Prisma } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/database/prisma.service";

export const COLLECTION_PAGE_SIZE = 48;
export const COLLECTION_MEDIA_TYPES = [
  MediaType.MOVIE,
  MediaType.TV_SHOW,
  MediaType.GAME,
  MediaType.BOARD_GAME,
  MediaType.MUSIC_TRACK,
] as const;

const COLLECTION_ALL_MEDIA_TYPES = COLLECTION_MEDIA_TYPES.filter(
  (type) => type !== MediaType.MUSIC_TRACK,
);

export type CollectionMediaType = (typeof COLLECTION_MEDIA_TYPES)[number];

export interface CollectionFilters {
  type?: CollectionMediaType;
  unidentified?: boolean;
  letter?: string;
  page?: number;
}

export interface CollectionPage {
  items: MediaItem[];
  availableLetters: Set<string>;
  page: number;
  totalPages: number;
  totalItems: number;
}

const detailInclude = (userId: string) =>
  ({
    externalIds: {
      orderBy: { provider: "asc" },
    },
    externalAliases: {
      orderBy: [{ providerNamespace: "asc" }, { externalId: "asc" }],
    },
    mediaTags: {
      where: { userId },
      include: {
        tag: true,
      },
      orderBy: [
        { source: "asc" },
        { providerNamespace: "asc" },
        { tag: { displayName: "asc" } },
      ],
    },
    logEntries: {
      where: { userId },
      orderBy: { loggedAt: "desc" },
    },
    episodes: {
      orderBy: [{ seasonNumber: "asc" }, { episodeNumber: "asc" }],
      include: {
        logEntries: {
          where: { userId },
          orderBy: { loggedAt: "desc" },
        },
      },
    },
  }) satisfies Prisma.MediaItemInclude;

export type MediaDetail = Prisma.MediaItemGetPayload<{
  include: ReturnType<typeof detailInclude>;
}>;

const letterFor = (sortTitle: string): string => {
  const firstCharacter = sortTitle.trim().charAt(0).toUpperCase();
  return /^[A-Z]$/.test(firstCharacter) ? firstCharacter : "#";
};

export class CollectionQueries {
  constructor(private readonly prisma: PrismaService) {}

  async findCollection(
    userId: string,
    filters: CollectionFilters,
  ): Promise<CollectionPage> {
    const items = await this.prisma.mediaItem.findMany({
      where: {
        type: filters.type ?? { in: [...COLLECTION_ALL_MEDIA_TYPES] },
        isSkeleton: filters.unidentified ? true : undefined,
        createdByUserId: userId,
      },
    });

    const sortedItems = items.sort((left, right) =>
      left.sortTitle.localeCompare(right.sortTitle, undefined, {
        sensitivity: "base",
      }),
    );
    const availableLetters = new Set(
      sortedItems.map((item) => letterFor(item.sortTitle)),
    );
    const letterItems = filters.letter
      ? sortedItems.filter(
          (item) => letterFor(item.sortTitle) === filters.letter,
        )
      : sortedItems;
    const totalItems = letterItems.length;
    const totalPages = Math.max(
      1,
      Math.ceil(totalItems / COLLECTION_PAGE_SIZE),
    );
    const page = Math.min(Math.max(filters.page ?? 1, 1), totalPages);
    const start = (page - 1) * COLLECTION_PAGE_SIZE;

    return {
      items: letterItems.slice(start, start + COLLECTION_PAGE_SIZE),
      availableLetters,
      page,
      totalPages,
      totalItems,
    };
  }

  async findDetail(userId: string, requestedId: string): Promise<MediaDetail> {
    const requestedItem = await this.prisma.mediaItem.findFirst({
      where: { id: requestedId, createdByUserId: userId },
      select: { id: true, type: true, parentId: true },
    });
    if (!requestedItem) {
      const redirect = await this.prisma.mediaItemMergeRedirect.findFirst({
        where: { sourceMediaItemId: requestedId, userId },
        select: { targetMediaItemId: true },
      });
      if (!redirect) {
        throw new NotFoundException("Media item not found");
      }

      return this.findDetail(userId, redirect.targetMediaItemId);
    }

    const item = await this.prisma.mediaItem.findFirst({
      where: {
        id:
          requestedItem.type === MediaType.TV_EPISODE
            ? (requestedItem.parentId ?? requestedItem.id)
            : requestedItem.id,
        createdByUserId: userId,
      },
      include: detailInclude(userId),
    });
    if (!item) {
      throw new NotFoundException("Media item not found");
    }

    return item;
  }

  async resolveItemId(
    userId: string,
    requestedId: string,
  ): Promise<string | null> {
    const item = await this.prisma.mediaItem.findFirst({
      where: { id: requestedId, createdByUserId: userId },
      select: { id: true },
    });
    if (item) {
      return item.id;
    }

    const redirect = await this.prisma.mediaItemMergeRedirect.findFirst({
      where: { sourceMediaItemId: requestedId, userId },
      select: { targetMediaItemId: true },
    });
    return redirect?.targetMediaItemId ?? null;
  }

  async findMergeCandidates(
    userId: string,
    sourceId: string,
    query: string,
  ): Promise<MediaItem[]> {
    const source = await this.prisma.mediaItem.findFirst({
      where: { id: sourceId, createdByUserId: userId },
      select: { id: true, type: true },
    });
    if (!source) {
      throw new NotFoundException("Media item not found");
    }
    if (source.type === MediaType.TV_EPISODE) {
      throw new BadRequestException(
        "TV episodes are merged through their parent shows",
      );
    }

    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      return [];
    }

    return this.prisma.mediaItem.findMany({
      where: {
        createdByUserId: userId,
        type: source.type,
        id: { not: source.id },
        OR: [
          { title: { contains: trimmedQuery } },
          {
            aliases: {
              some: {
                userId,
                alias: { contains: trimmedQuery },
              },
            },
          },
        ],
      },
      orderBy: { title: "asc" },
      take: 20,
    });
  }
}
