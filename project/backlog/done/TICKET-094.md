# TICKET-094: Main Genre Resolution and Override

**Feature:** [FEA-032: Item Main Genres and Subgenres](../../features/FEA-032-item-main-genres-and-subgenres.md)

## Scope
- Add `MediaItemTag.genreRank` (provider order, set on identify/refetch) with a migration that backfills ranks from link creation order.
- Add `MediaItem.mainGenre` (nullable canonical genre) saved from the edit screen; values that are not one of the item's genres are rejected.
- `resolveItemGenres` returns the main genre (user pick if still valid, else the provider's first non-dropped genre) and subgenres (all other canonical genres, including promoted keyword themes). Manual tags never count.

## Acceptance Criteria
- [x] Provider main, user override, stale override, and dropped provider genres are unit tested
- [x] Genre ranks are written on identify/refetch and backfilled by migration
- [x] Invalid main genre picks are rejected on save
