-- AlterTable
ALTER TABLE "MediaItemTag" ADD COLUMN "genreRank" INTEGER;

-- Backfill: provider tag links were created in the provider's order with sequential ids, so ordering an item's
-- genre links by id recovers the provider's genre order (rank 0 is the provider's main genre).
UPDATE "MediaItemTag" SET "genreRank" = (
  SELECT COUNT(*) FROM "MediaItemTag" AS "earlier"
  WHERE "earlier"."userId" = "MediaItemTag"."userId"
    AND "earlier"."mediaItemId" = "MediaItemTag"."mediaItemId"
    AND "earlier"."providerNamespace" = "MediaItemTag"."providerNamespace"
    AND "earlier"."source" = 'PROVIDER'
    AND "earlier"."isGenre" = true
    AND "earlier"."id" < "MediaItemTag"."id"
)
WHERE "source" = 'PROVIDER' AND "isGenre" = true;
