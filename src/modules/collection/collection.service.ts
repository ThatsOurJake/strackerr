import { Injectable, Optional } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import type { MediaItem } from "@prisma/client";
import { PrismaService } from "../../infrastructure/database/prisma.service";
import {
  COLLECTION_MEDIA_TYPES,
  type CollectionFilters,
  type CollectionMediaType,
  type CollectionPage,
  CollectionQueries,
  type MediaDetail,
} from "./collection.queries";
import {
  CollectionItemOperations,
  type ItemBulkEditInput,
  type ItemBulkEditResult,
  type ItemRemovalResult,
} from "./collection-item.operations";
import {
  CollectionMergeOperations,
  type MediaItemMergeResult,
  type MergeMediaItemsInput,
} from "./collection-merge.operations";
import {
  CollectionTvOperations,
  type MovieToTvShowConversionResult,
  type ShowPlayAssignment,
  type ShowPlayAssignmentResult,
} from "./collection-tv.operations";

export {
  COLLECTION_MEDIA_TYPES,
  COLLECTION_PAGE_SIZE,
  type CollectionFilters,
  type CollectionMediaType,
  type CollectionPage,
  type MediaDetail,
} from "./collection.queries";
export type {
  ExternalAliasDraft,
  ItemBulkEditInput,
  ItemBulkEditResult,
  ItemRemovalResult,
} from "./collection-item.operations";
export {
  MERGE_METADATA_FIELDS,
  type MediaItemMergeResult,
  type MergeMediaItemsInput,
  type MergeMetadataField,
} from "./collection-merge.operations";
export type {
  MovieToTvShowConversionResult,
  ShowPlayAssignment,
  ShowPlayAssignmentResult,
} from "./collection-tv.operations";

@Injectable()
export class CollectionService {
  private readonly queries: CollectionQueries;
  private readonly items: CollectionItemOperations;
  private readonly merges: CollectionMergeOperations;
  private readonly tv: CollectionTvOperations;

  constructor(prisma: PrismaService, @Optional() events?: EventEmitter2) {
    this.queries = new CollectionQueries(prisma);
    this.items = new CollectionItemOperations(prisma, this.queries, events);
    this.merges = new CollectionMergeOperations(prisma, events);
    this.tv = new CollectionTvOperations(prisma, events);
  }

  isCollectionType(type: string): type is CollectionMediaType {
    return COLLECTION_MEDIA_TYPES.some((mediaType) => mediaType === type);
  }

  findCollection(
    userId: string,
    filters: CollectionFilters,
  ): Promise<CollectionPage> {
    return this.queries.findCollection(userId, filters);
  }

  findDetail(userId: string, requestedId: string): Promise<MediaDetail> {
    return this.queries.findDetail(userId, requestedId);
  }

  resolveItemId(userId: string, requestedId: string): Promise<string | null> {
    return this.queries.resolveItemId(userId, requestedId);
  }

  findMergeCandidates(
    userId: string,
    sourceId: string,
    query: string,
  ): Promise<MediaItem[]> {
    return this.queries.findMergeCandidates(userId, sourceId, query);
  }

  mergeItemsForUser(
    userId: string,
    input: MergeMediaItemsInput,
  ): Promise<MediaItemMergeResult> {
    return this.merges.mergeItemsForUser(userId, input);
  }

  bulkEditItem(
    userId: string,
    requestedId: string,
    input: ItemBulkEditInput,
  ): Promise<ItemBulkEditResult> {
    return this.items.bulkEditItem(userId, requestedId, input);
  }

  removeItemForUser(
    userId: string,
    requestedId: string,
    confirmTitle?: string,
  ): Promise<ItemRemovalResult> {
    return this.items.removeItemForUser(userId, requestedId, confirmTitle);
  }

  convertMovieToTvShowForUser(
    userId: string,
    itemId: string,
  ): Promise<MovieToTvShowConversionResult> {
    return this.tv.convertMovieToTvShowForUser(userId, itemId);
  }

  assignShowPlaysForUser(
    userId: string,
    showId: string,
    assignments: ShowPlayAssignment[],
  ): Promise<ShowPlayAssignmentResult> {
    return this.tv.assignShowPlaysForUser(userId, showId, assignments);
  }
}
