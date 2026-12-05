# TICKET-091: Store Provider Genres Separately From Tags

**Feature:** [FEA-031: Cross-Type Genres](../../features/FEA-031-cross-type-genres.md)

## Goal
Distinguish real genres from keywords, community tags, and mechanics in provider metadata.

## Scope
- Add optional `genres` to provider search and detail results: TMDB genres, IGDB genres and themes, AniList genres, BGG categories, MusicBrainz genres.
- Add `MediaItemTag.isGenre` (default `false`) and set it in `replaceProviderTagsForItem` on identify and refetch.
- Migration backfills existing provider links whose tag matches the provider's official genre list (all MusicBrainz links).
- Expose `genres` in the provider search API response.

## Acceptance Criteria
- [x] Providers report genres separately and keep tags unchanged
- [x] Identify and refetch flag genre links
- [x] Existing provider links are classified by the migration
- [x] Unit tests cover provider genres and genre flagging
