import { BadRequestException, NotFoundException } from "@nestjs/common";
import type { EventEmitter2 } from "@nestjs/event-emitter";
import {
  MediaType,
  MergeRedirectIdentityKind,
  type Prisma,
} from "@prisma/client";
import type { PrismaService } from "../../infrastructure/database/prisma.service";
import { Events } from "../../infrastructure/events/event-names";
import {
  computeMediaSortTitle,
  normaliseMediaAlias,
} from "../media/media-service-helpers/media.utils";

export const MERGE_METADATA_FIELDS = [
  "title",
  "description",
  "year",
  "duration",
  "artwork",
  "isSkeleton",
] as const;

export type MergeMetadataField = (typeof MERGE_METADATA_FIELDS)[number];

export interface MergeMediaItemsInput {
  sourceId: string;
  targetId: string;
  sourceFields: MergeMetadataField[];
}

export interface MediaItemMergeResult {
  targetItemId: string;
  sourceItemId: string;
  deletedMediaItemIds: string[];
}

const mergeItemInclude = {
  aliases: true,
  externalIds: true,
  externalAliases: true,
  mediaTags: true,
  logEntries: true,
  episodes: {
    include: {
      aliases: true,
      externalIds: true,
      externalAliases: true,
      mediaTags: true,
      logEntries: true,
    },
  },
} satisfies Prisma.MediaItemInclude;

type MergeMediaItem = Prisma.MediaItemGetPayload<{
  include: typeof mergeItemInclude;
}>;
type MergeEpisode = MergeMediaItem["episodes"][number];
type MergeRelatedItem = Pick<
  MergeMediaItem,
  | "id"
  | "title"
  | "aliases"
  | "externalIds"
  | "externalAliases"
  | "mediaTags"
  | "logEntries"
>;

const episodePosition = (episode: MergeEpisode): string =>
  `${episode.seasonNumber ?? ""}:${episode.episodeNumber ?? ""}`;

const tagLinkKey = (
  tag: Pick<
    MergeRelatedItem["mediaTags"][number],
    "tagId" | "source" | "providerNamespace"
  >,
): string => `${tag.tagId}:${tag.source}:${tag.providerNamespace}`;

export class CollectionMergeOperations {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events?: EventEmitter2,
  ) {}

  async mergeItemsForUser(
    userId: string,
    input: MergeMediaItemsInput,
  ): Promise<MediaItemMergeResult> {
    if (input.sourceId === input.targetId) {
      throw new BadRequestException(
        "Choose two different media items to merge",
      );
    }

    const sourceFields = new Set(input.sourceFields);
    if (sourceFields.size !== input.sourceFields.length) {
      throw new BadRequestException(
        "Duplicate merge metadata selections are not allowed",
      );
    }
    for (const field of sourceFields) {
      if (!MERGE_METADATA_FIELDS.includes(field)) {
        throw new BadRequestException("Unknown merge metadata selection");
      }
    }

    const result = await this.prisma.$transaction(async (transaction) => {
      const items = await transaction.mediaItem.findMany({
        where: {
          id: { in: [input.sourceId, input.targetId] },
          createdByUserId: userId,
        },
        include: mergeItemInclude,
      });
      if (items.length !== 2) {
        throw new NotFoundException(
          "One or more media items could not be found",
        );
      }

      const source = items.find((item) => item.id === input.sourceId);
      const target = items.find((item) => item.id === input.targetId);
      if (!source || !target) {
        throw new NotFoundException(
          "One or more media items could not be found",
        );
      }
      if (source.type !== target.type) {
        throw new BadRequestException(
          "Only media items with the same type can be merged",
        );
      }
      if (source.type === MediaType.TV_EPISODE) {
        throw new BadRequestException(
          "TV episodes are merged through their parent shows",
        );
      }

      const deletedMediaItemIds = await this.mergeItemData(
        transaction,
        userId,
        source,
        target,
        sourceFields,
      );

      await transaction.mediaItemMergeRedirect.updateMany({
        where: { userId, targetMediaItemId: source.id },
        data: { targetMediaItemId: target.id },
      });
      await transaction.mediaItemMergeRedirect.create({
        data: {
          userId,
          sourceMediaItemId: source.id,
          sourceTitle: source.title,
          targetMediaItemId: target.id,
          identities: {
            create: this.mergeRedirectIdentities(source),
          },
        },
      });

      await transaction.mediaItem.delete({ where: { id: source.id } });

      return { deletedMediaItemIds, source, target };
    });

    this.events?.emit(Events.MEDIA_ITEM_CHANGED, { userId });
    this.events?.emit(Events.LOG_ENTRY_CHANGED, { userId });
    for (const mediaItemId of result.deletedMediaItemIds) {
      this.events?.emit(Events.MEDIA_ITEM_DELETED, { mediaItemId });
    }
    if (sourceFields.has("artwork") && result.source.imageSourceUrl) {
      this.events?.emit(Events.IMAGE_CACHE, {
        mediaItemId: result.target.id,
        sourceUrl: result.source.imageSourceUrl,
      });
    }

    return {
      targetItemId: result.target.id,
      sourceItemId: result.source.id,
      deletedMediaItemIds: result.deletedMediaItemIds,
    };
  }

  private async mergeItemData(
    transaction: Prisma.TransactionClient,
    userId: string,
    source: MergeMediaItem,
    target: MergeMediaItem,
    sourceFields: Set<MergeMetadataField>,
  ): Promise<string[]> {
    const targetData: Prisma.MediaItemUpdateInput = {};
    if (sourceFields.has("title")) {
      targetData.title = source.title;
      targetData.sortTitle = computeMediaSortTitle(source.title);
    }
    if (sourceFields.has("description")) {
      targetData.description = source.description;
    }
    if (sourceFields.has("year")) {
      targetData.year = source.year;
    }
    if (sourceFields.has("duration")) {
      targetData.duration = source.duration;
    }
    if (sourceFields.has("artwork")) {
      targetData.imageSourceUrl = source.imageSourceUrl;
      targetData.imageUrl = null;
    }
    if (sourceFields.has("isSkeleton")) {
      targetData.isSkeleton = source.isSkeleton;
    }
    if (Object.keys(targetData).length > 0) {
      await transaction.mediaItem.update({
        where: { id: target.id },
        data: targetData,
      });
    }

    await this.transferItemRelations(transaction, userId, source, target);

    const deletedMediaItemIds = [source.id];
    if (source.type !== MediaType.TV_SHOW) {
      return deletedMediaItemIds;
    }

    const targetEpisodesByPosition = new Map(
      target.episodes.map((episode) => [episodePosition(episode), episode]),
    );
    const sourceEpisodesToMove: string[] = [];
    for (const sourceEpisode of source.episodes) {
      const targetEpisode = targetEpisodesByPosition.get(
        episodePosition(sourceEpisode),
      );
      if (!targetEpisode) {
        sourceEpisodesToMove.push(sourceEpisode.id);
        continue;
      }

      await this.transferItemRelations(
        transaction,
        userId,
        sourceEpisode,
        targetEpisode,
      );
      await transaction.mediaItem.delete({ where: { id: sourceEpisode.id } });
      deletedMediaItemIds.push(sourceEpisode.id);
    }

    if (sourceEpisodesToMove.length > 0) {
      await transaction.mediaItem.updateMany({
        where: {
          id: { in: sourceEpisodesToMove },
          createdByUserId: userId,
        },
        data: { parentId: target.id },
      });
    }

    return deletedMediaItemIds;
  }

  private async transferItemRelations(
    transaction: Prisma.TransactionClient,
    userId: string,
    source: MergeRelatedItem,
    target: MergeRelatedItem,
  ): Promise<void> {
    await this.transferTitleAliases(transaction, userId, source, target);

    await transaction.mediaExternalId.updateMany({
      where: { mediaItemId: source.id, userId },
      data: { mediaItemId: target.id },
    });
    await transaction.mediaExternalAlias.updateMany({
      where: { mediaItemId: source.id, userId },
      data: { mediaItemId: target.id },
    });
    await transaction.logEntry.updateMany({
      where: { mediaItemId: source.id, userId },
      data: { mediaItemId: target.id },
    });

    const targetTagKeys = new Set(
      target.mediaTags.map((tag) => tagLinkKey(tag)),
    );
    const duplicateTagIds = source.mediaTags
      .filter((tag) => targetTagKeys.has(tagLinkKey(tag)))
      .map((tag) => tag.id);
    if (duplicateTagIds.length > 0) {
      await transaction.mediaItemTag.deleteMany({
        where: { id: { in: duplicateTagIds }, userId },
      });
    }

    const tagIdsToMove = source.mediaTags
      .filter((tag) => !duplicateTagIds.includes(tag.id))
      .map((tag) => tag.id);
    if (tagIdsToMove.length > 0) {
      await transaction.mediaItemTag.updateMany({
        where: { id: { in: tagIdsToMove }, userId },
        data: { mediaItemId: target.id },
      });
    }
  }

  private async transferTitleAliases(
    transaction: Prisma.TransactionClient,
    userId: string,
    source: MergeRelatedItem,
    target: MergeRelatedItem,
  ): Promise<void> {
    const targetAliasValues = new Set(
      target.aliases.map((alias) => alias.alias),
    );
    const duplicateAliasIds = source.aliases
      .filter((alias) => targetAliasValues.has(alias.alias))
      .map((alias) => alias.id);
    if (duplicateAliasIds.length > 0) {
      await transaction.mediaAlias.deleteMany({
        where: { id: { in: duplicateAliasIds }, userId },
      });
    }

    const aliasIdsToMove = source.aliases
      .filter((alias) => !duplicateAliasIds.includes(alias.id))
      .map((alias) => alias.id);
    if (aliasIdsToMove.length > 0) {
      await transaction.mediaAlias.updateMany({
        where: { id: { in: aliasIdsToMove }, userId },
        data: { mediaItemId: target.id },
      });
    }

    const sourceTitleAlias = normaliseMediaAlias(source.title);
    const sourceHasTitleAlias = source.aliases.some(
      (alias) => alias.alias === sourceTitleAlias,
    );
    if (!targetAliasValues.has(sourceTitleAlias) && !sourceHasTitleAlias) {
      await transaction.mediaAlias.create({
        data: {
          userId,
          mediaItemId: target.id,
          alias: sourceTitleAlias,
        },
      });
    }
  }

  private mergeRedirectIdentities(
    source: MergeMediaItem,
  ): Prisma.MediaItemMergeRedirectIdentityCreateWithoutRedirectInput[] {
    const identities = new Map<
      string,
      Prisma.MediaItemMergeRedirectIdentityCreateWithoutRedirectInput
    >();

    for (const identity of source.externalIds) {
      const key = `${MergeRedirectIdentityKind.CANONICAL}:${identity.provider}:${identity.externalId}`;
      identities.set(key, {
        kind: MergeRedirectIdentityKind.CANONICAL,
        namespace: identity.provider,
        externalId: identity.externalId,
      });
    }
    for (const identity of source.externalAliases) {
      const key = `${MergeRedirectIdentityKind.EXTERNAL_ALIAS}:${identity.providerNamespace}:${identity.externalId}`;
      identities.set(key, {
        kind: MergeRedirectIdentityKind.EXTERNAL_ALIAS,
        namespace: identity.providerNamespace,
        externalId: identity.externalId,
      });
    }

    return [...identities.values()];
  }
}
