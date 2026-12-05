import { TagLinkSource } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/database/prisma.service";
import { resolveItemGenres } from "./genre-vocabulary";
import { seriesKeyForType, type WrappedItemGenres } from "./wrapped.calculations";

export const findItemGenres = async (
  prisma: PrismaService,
  userId: string,
  itemIds: string[],
): Promise<Map<string, WrappedItemGenres>> => {
  const itemGenres = new Map<string, WrappedItemGenres>();
  if (itemIds.length === 0) {
    return itemGenres;
  }
  const rows = await prisma.mediaItemTag.findMany({
    where: { userId, mediaItemId: { in: itemIds }, source: TagLinkSource.PROVIDER },
    select: {
      mediaItemId: true,
      isGenre: true,
      genreRank: true,
      mediaItem: { select: { type: true, mainGenre: true } },
      tag: { select: { displayName: true } },
    },
  });
  const rowsByItem = new Map<string, typeof rows>();
  for (const row of rows) {
    rowsByItem.set(row.mediaItemId, [...(rowsByItem.get(row.mediaItemId) ?? []), row]);
  }
  for (const [itemId, itemRows] of rowsByItem) {
    const { mediaItem } = itemRows[0];
    const resolved = resolveItemGenres(
      itemRows.map((row) => ({
        label: row.tag.displayName,
        isGenre: row.isGenre,
        genreRank: row.genreRank,
        source: TagLinkSource.PROVIDER,
      })),
      seriesKeyForType(mediaItem.type),
      mediaItem.mainGenre,
    );
    itemGenres.set(itemId, { main: resolved.main, subgenres: resolved.subgenres });
  }
  return itemGenres;
};
