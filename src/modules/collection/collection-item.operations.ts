import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import type { EventEmitter2 } from "@nestjs/event-emitter";
import { TagLinkSource } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/database/prisma.service";
import { Events } from "../../infrastructure/events/event-names";
import { stripHtmlTags } from "../../infrastructure/security/sanitize-string";
import { normalizeExternalAlias } from "../media/external-alias.validator";
import {
  computeMediaSortTitle,
  normalizeTagInputs,
} from "../media/media-service-helpers/media.utils";
import { resolveItemGenres } from "../stats/genre-vocabulary";
import { seriesKeyForType } from "../stats/wrapped.calculations";
import type { CollectionQueries, MediaDetail } from "./collection.queries";

export interface ExternalAliasDraft {
  id?: string;
  providerNamespace: string;
  externalId: string;
  remove?: boolean;
}

export interface ItemBulkEditInput {
  title: string;
  description: string | null;
  removeLogEntryIds: string[];
  aliases: ExternalAliasDraft[];
  addTags: string[];
  removeTagIds: string[];
  // undefined leaves the main genre unchanged; null clears it.
  mainGenre?: string | null;
}

export interface ItemBulkEditResult {
  itemId: string;
  stillAccessible: boolean;
}

export interface ItemRemovalResult {
  removed: boolean;
  itemTitle?: string;
}

export class CollectionItemOperations {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queries: CollectionQueries,
    private readonly events?: EventEmitter2,
  ) {}

  async bulkEditItem(
    userId: string,
    requestedId: string,
    input: ItemBulkEditInput,
  ): Promise<ItemBulkEditResult> {
    const item = await this.queries.findDetail(userId, requestedId);
    const title = stripHtmlTags(input.title).trim();
    if (!title) {
      throw new BadRequestException("Title is required");
    }

    const allowedLogEntryIds = new Set<string>([
      ...item.logEntries.map((entry) => entry.id),
      ...item.episodes.flatMap((episode) =>
        episode.logEntries.map((entry) => entry.id),
      ),
    ]);

    const dedupedRemovalIds = [...new Set(input.removeLogEntryIds)];
    for (const logEntryId of dedupedRemovalIds) {
      if (!allowedLogEntryIds.has(logEntryId)) {
        throw new ForbiddenException(
          "You cannot remove one or more selected history rows",
        );
      }
    }

    const stillAccessible = true;
    const dedupedTagRemovals = [...new Set(input.removeTagIds)];
    const allowedTagIds = new Set(
      item.mediaTags.map((mediaTag) => mediaTag.tagId),
    );
    for (const tagId of dedupedTagRemovals) {
      if (!allowedTagIds.has(tagId)) {
        throw new ForbiddenException(
          "You cannot remove one or more selected tags",
        );
      }
    }

    const normalizedNewTags = normalizeTagInputs(input.addTags, stripHtmlTags);

    const mainGenre = input.mainGenre?.trim() || null;
    if (mainGenre) {
      const itemGenres = resolveItemGenres(
        item.mediaTags.map((mediaTag) => ({
          label: mediaTag.tag.displayName,
          isGenre: mediaTag.isGenre,
          genreRank: mediaTag.genreRank,
          source: mediaTag.source,
        })),
        seriesKeyForType(item.type),
        null,
      );
      if (!itemGenres.all.some((genre) => genre.name === mainGenre)) {
        throw new BadRequestException(
          "Main genre must be one of this item's genres",
        );
      }
    }

    const finalAliases = input.aliases
      .filter((alias) => !alias.remove)
      .map((alias) => ({
        id: alias.id,
        providerNamespace: alias.providerNamespace.trim(),
        externalId: alias.externalId.trim(),
      }))
      .filter((alias) => alias.providerNamespace || alias.externalId);

    const normalizedAliases = finalAliases.map((alias, index) => {
      if (!alias.providerNamespace || !alias.externalId) {
        throw new BadRequestException(
          `Alias row ${index + 1} must include both provider and external ID`,
        );
      }
      return {
        id: alias.id,
        ...normalizeExternalAlias(alias.providerNamespace, alias.externalId),
      };
    });

    const seenAliases = new Set<string>();
    for (const alias of normalizedAliases) {
      const key = `${alias.providerNamespace}::${alias.externalId}`;
      if (seenAliases.has(key)) {
        throw new ConflictException("Duplicate aliases are not allowed");
      }
      seenAliases.add(key);
    }

    await this.prisma.$transaction(async (transaction) => {
      const existingAliases = await transaction.mediaExternalAlias.findMany({
        where: { mediaItemId: item.id },
        select: { id: true },
      });
      const existingAliasIds = new Set(
        existingAliases.map((alias) => alias.id),
      );

      for (const alias of input.aliases) {
        if (alias.id && !existingAliasIds.has(alias.id)) {
          throw new ForbiddenException(
            "You cannot edit one or more selected aliases",
          );
        }
      }

      if (normalizedAliases.length > 0) {
        const aliasOrClauses = normalizedAliases.map((alias) => ({
          providerNamespace: alias.providerNamespace,
          externalId: alias.externalId,
        }));

        const aliasConflicts = await transaction.mediaExternalAlias.findMany({
          where: {
            OR: aliasOrClauses,
            userId,
            mediaItemId: { not: item.id },
          },
          select: {
            providerNamespace: true,
            externalId: true,
          },
        });
        if (aliasConflicts.length > 0) {
          throw new ConflictException(
            "Alias is already assigned to another media item",
          );
        }

        const canonicalConflicts = await transaction.mediaExternalId.findMany({
          where: {
            OR: normalizedAliases.map((alias) => ({
              provider: alias.providerNamespace,
              externalId: alias.externalId,
            })),
            userId,
            mediaItemId: { not: item.id },
          },
          select: {
            provider: true,
            externalId: true,
          },
        });
        if (canonicalConflicts.length > 0) {
          throw new ConflictException(
            "Alias conflicts with an existing canonical provider ID",
          );
        }
      }

      await transaction.mediaItem.update({
        where: { id: item.id },
        data: {
          title,
          sortTitle: computeMediaSortTitle(title),
          description: input.description?.trim()
            ? stripHtmlTags(input.description)
            : null,
          ...(input.mainGenre === undefined ? {} : { mainGenre }),
        },
      });

      if (dedupedRemovalIds.length > 0) {
        const deleted = await transaction.logEntry.deleteMany({
          where: {
            id: { in: dedupedRemovalIds },
            userId,
          },
        });
        if (deleted.count !== dedupedRemovalIds.length) {
          throw new ForbiddenException(
            "You cannot remove one or more selected history rows",
          );
        }
      }

      await transaction.mediaExternalAlias.deleteMany({
        where: { mediaItemId: item.id },
      });
      if (normalizedAliases.length > 0) {
        await transaction.mediaExternalAlias.createMany({
          data: normalizedAliases.map((alias) => ({
            userId,
            mediaItemId: item.id,
            providerNamespace: alias.providerNamespace,
            externalId: alias.externalId,
          })),
        });
      }

      if (dedupedTagRemovals.length > 0) {
        const removedLinks = await transaction.mediaItemTag.deleteMany({
          where: {
            userId,
            mediaItemId: item.id,
            tagId: { in: dedupedTagRemovals },
          },
        });
        if (removedLinks.count !== dedupedTagRemovals.length) {
          throw new ForbiddenException(
            "You cannot remove one or more selected tags",
          );
        }
      }

      if (normalizedNewTags.length > 0) {
        const existingTags = await transaction.tag.findMany({
          where: {
            userId,
            normalizedKey: {
              in: normalizedNewTags.map((tag) => tag.normalizedKey),
            },
          },
        });
        const existingTagsByKey = new Map(
          existingTags.map((tag) => [tag.normalizedKey, tag]),
        );

        for (const newTag of normalizedNewTags) {
          if (existingTagsByKey.has(newTag.normalizedKey)) {
            continue;
          }

          const created = await transaction.tag.create({
            data: {
              userId,
              normalizedKey: newTag.normalizedKey,
              displayName: newTag.label,
            },
          });
          existingTagsByKey.set(newTag.normalizedKey, created);
        }

        const existingLinks = await transaction.mediaItemTag.findMany({
          where: {
            userId,
            mediaItemId: item.id,
            source: TagLinkSource.MANUAL,
          },
          include: {
            tag: true,
          },
        });
        const existingManualKeys = new Set(
          existingLinks.map((link) => link.tag.normalizedKey),
        );

        const linksToCreate = normalizedNewTags
          .filter((tag) => !existingManualKeys.has(tag.normalizedKey))
          .map((tag) => {
            const resolvedTag = existingTagsByKey.get(tag.normalizedKey);
            if (!resolvedTag) {
              throw new Error("Tag resolution failed");
            }

            return {
              userId,
              mediaItemId: item.id,
              tagId: resolvedTag.id,
              source: TagLinkSource.MANUAL,
              providerNamespace: "",
            };
          });

        if (linksToCreate.length > 0) {
          await transaction.mediaItemTag.createMany({ data: linksToCreate });
        }
      }
    });

    return {
      itemId: item.id,
      stillAccessible,
    };
  }

  async removeItemForUser(
    userId: string,
    requestedId: string,
    confirmTitle?: string,
  ): Promise<ItemRemovalResult> {
    let item: MediaDetail;

    try {
      item = await this.queries.findDetail(userId, requestedId);
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof ForbiddenException
      ) {
        return { removed: false };
      }
      throw error;
    }

    if ((confirmTitle ?? "").trim() !== item.title.trim()) {
      return { removed: false };
    }

    const removableMediaItemIds = [
      item.id,
      ...item.episodes.map((episode) => episode.id),
    ];

    const result = await this.prisma.$transaction(async (transaction) => {
      const removedEntries = await transaction.logEntry.deleteMany({
        where: {
          userId,
          mediaItemId: { in: removableMediaItemIds },
        },
      });

      const deletedItems = await transaction.mediaItem.deleteMany({
        where: {
          id: { in: removableMediaItemIds },
          createdByUserId: userId,
        },
      });

      return {
        removedEntries: removedEntries.count,
        removedOwnership: deletedItems.count > 0,
      };
    });

    if (!result.removedOwnership && result.removedEntries === 0) {
      return { removed: false };
    }

    if (result.removedEntries > 0) {
      this.events?.emit(Events.LOG_ENTRY_CHANGED, { userId });
    }

    return {
      removed: true,
      itemTitle: item.title,
    };
  }
}
