-- Backfill movie activity logged through the API before omitted durations defaulted to the movie runtime.
UPDATE "LogEntry"
SET "duration" = (
  SELECT "MediaItem"."duration" FROM "MediaItem" WHERE "MediaItem"."id" = "LogEntry"."mediaItemId"
)
WHERE "source" = 'API'
  AND "duration" IS NULL
  AND EXISTS (
    SELECT 1 FROM "MediaItem"
    WHERE "MediaItem"."id" = "LogEntry"."mediaItemId"
      AND "MediaItem"."type" = 'MOVIE'
      AND "MediaItem"."duration" > 0
  );
