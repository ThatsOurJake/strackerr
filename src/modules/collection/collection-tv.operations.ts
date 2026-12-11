import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import type { EventEmitter2 } from "@nestjs/event-emitter";
import {
  MediaType,
  MergeRedirectIdentityKind,
  TagLinkSource,
} from "@prisma/client";
import type { PrismaService } from "../../infrastructure/database/prisma.service";
import { Events } from "../../infrastructure/events/event-names";
import { computeMediaSortTitle } from "../media/media-service-helpers/media.utils";

export interface MovieToTvShowConversionResult {
  itemId: string;
  title: string;
  playCount: number;
}

/** Moves one show-level play onto an existing episode or a season/episode position. */
export type ShowPlayAssignment =
  | { logEntryId: string; episodeId: string }
  | { logEntryId: string; seasonNumber: number; episodeNumber: number };

export interface ShowPlayAssignmentResult {
  assigned: number;
  remaining: number;
}

export class CollectionTvOperations {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events?: EventEmitter2,
  ) {}

  /**
   * Fixes a series imported as a movie. Movie provider data is cleared so the item can be identified as a show;
   * plays stay on the show until they are assigned to episodes.
   */
  async convertMovieToTvShowForUser(
    userId: string,
    itemId: string,
  ): Promise<MovieToTvShowConversionResult> {
    const item = await this.prisma.mediaItem.findFirst({
      where: { id: itemId, createdByUserId: userId },
      select: { id: true, type: true, title: true },
    });
    if (!item) {
      throw new NotFoundException("Media item not found");
    }
    if (item.type !== MediaType.MOVIE) {
      throw new BadRequestException("Only movies can be converted to TV shows");
    }

    const playCount = await this.prisma.$transaction(async (transaction) => {
      await transaction.mediaExternalId.deleteMany({
        where: { mediaItemId: item.id, userId },
      });
      await transaction.mediaItemTag.deleteMany({
        where: { mediaItemId: item.id, userId, source: TagLinkSource.PROVIDER },
      });
      // Movie provider ids from earlier merges would otherwise resolve to this show.
      await transaction.mediaItemMergeRedirectIdentity.deleteMany({
        where: {
          kind: MergeRedirectIdentityKind.CANONICAL,
          redirect: { userId, targetMediaItemId: item.id },
        },
      });
      await transaction.mediaItem.update({
        where: { id: item.id },
        data: {
          type: MediaType.TV_SHOW,
          isSkeleton: true,
          duration: null,
          mainGenre: null,
        },
      });
      return transaction.logEntry.count({
        where: { mediaItemId: item.id, userId },
      });
    });

    this.events?.emit(Events.MEDIA_ITEM_CHANGED, { userId });
    this.events?.emit(Events.LOG_ENTRY_CHANGED, { userId });

    return { itemId: item.id, title: item.title, playCount };
  }

  async assignShowPlaysForUser(
    userId: string,
    showId: string,
    assignments: ShowPlayAssignment[],
  ): Promise<ShowPlayAssignmentResult> {
    const show = await this.prisma.mediaItem.findFirst({
      where: { id: showId, createdByUserId: userId },
      select: {
        id: true,
        type: true,
        title: true,
        logEntries: { where: { userId }, select: { id: true } },
        episodes: {
          select: {
            id: true,
            seasonNumber: true,
            episodeNumber: true,
            duration: true,
          },
        },
      },
    });
    if (!show) {
      throw new NotFoundException("Media item not found");
    }
    if (show.type !== MediaType.TV_SHOW) {
      throw new BadRequestException(
        "Plays can only be assigned to episodes of a TV show",
      );
    }

    const showPlayIds = new Set(show.logEntries.map((entry) => entry.id));
    const episodesById = new Map(
      show.episodes.map((episode) => [episode.id, episode]),
    );
    const seenPlayIds = new Set<string>();
    for (const assignment of assignments) {
      if (
        !showPlayIds.has(assignment.logEntryId) ||
        seenPlayIds.has(assignment.logEntryId)
      ) {
        throw new ForbiddenException(
          "You cannot assign one or more selected plays",
        );
      }
      seenPlayIds.add(assignment.logEntryId);
      if ("episodeId" in assignment) {
        if (!episodesById.has(assignment.episodeId)) {
          throw new ForbiddenException("Choose an episode from this show");
        }
      } else if (
        !Number.isInteger(assignment.seasonNumber) ||
        !Number.isInteger(assignment.episodeNumber) ||
        assignment.seasonNumber < 0 ||
        assignment.episodeNumber < 1
      ) {
        throw new BadRequestException(
          "Enter a season of 0 or more and an episode of 1 or more",
        );
      }
    }

    if (assignments.length === 0) {
      return { assigned: 0, remaining: showPlayIds.size };
    }

    const episodesByPosition = new Map(
      show.episodes.map((episode) => [
        `${episode.seasonNumber}:${episode.episodeNumber}`,
        episode,
      ]),
    );
    await this.prisma.$transaction(async (transaction) => {
      for (const assignment of assignments) {
        let episode =
          "episodeId" in assignment
            ? episodesById.get(assignment.episodeId)
            : episodesByPosition.get(
                `${assignment.seasonNumber}:${assignment.episodeNumber}`,
              );
        if (!episode && !("episodeId" in assignment)) {
          const episodeTitle = `${show.title} S${assignment.seasonNumber}E${assignment.episodeNumber}`;
          episode = await transaction.mediaItem.create({
            data: {
              title: episodeTitle,
              sortTitle: computeMediaSortTitle(episodeTitle),
              type: MediaType.TV_EPISODE,
              isSkeleton: true,
              createdByUserId: userId,
              parentId: show.id,
              seasonNumber: assignment.seasonNumber,
              episodeNumber: assignment.episodeNumber,
            },
            select: {
              id: true,
              seasonNumber: true,
              episodeNumber: true,
              duration: true,
            },
          });
          episodesByPosition.set(
            `${assignment.seasonNumber}:${assignment.episodeNumber}`,
            episode,
          );
        }
        if (!episode) {
          throw new ForbiddenException("Choose an episode from this show");
        }

        const moved = await transaction.logEntry.updateMany({
          where: { id: assignment.logEntryId, userId, mediaItemId: show.id },
          // The episode's runtime replaces the movie runtime the play was logged with.
          data: {
            mediaItemId: episode.id,
            ...(episode.duration ? { duration: episode.duration } : {}),
          },
        });
        if (moved.count !== 1) {
          throw new ConflictException(
            "One or more plays changed while saving. Try again.",
          );
        }
      }
    });

    this.events?.emit(Events.MEDIA_ITEM_CHANGED, { userId });
    this.events?.emit(Events.LOG_ENTRY_CHANGED, { userId });

    return {
      assigned: assignments.length,
      remaining: showPlayIds.size - assignments.length,
    };
  }
}
