# TICKET-092: Shared Cross-Type Genre Vocabulary

**Feature:** [FEA-031: Cross-Type Genres](../../features/FEA-031-cross-type-genres.md)

## Goal
Make genres comparable across media types and providers.

## Scope
- `canonicalGenres(raw, type)` maps provider genre names onto a shared vocabulary, splits combined genres, drops genres that say nothing about taste, and groups MusicBrainz genres into families (first match wins).
- Unmapped genres pass through in title case.
- Genre-like themes that providers file as keywords are promoted to genres by pattern: Boys' Love ("boys' love (bl)", yaoi), Girls' Love ("girls' love (gl)", yuri), and LGBTQ+ (lgbt*, gay, lesbian, bisexual, transgender, non-binary, queer, sapphic, coming out, drag queen/race). Promotion happens when reading, so `isGenre` stays a faithful record of provider genres and new patterns need no migration.
- Wrapped top genres and taste badges use only genre-flagged provider links mapped through the vocabulary; manual tags are excluded.

## Acceptance Criteria
- [x] Combined, synonym, and junk genres map as expected across providers
- [x] Music genres group into readable families
- [x] Promoted keywords map to Boys' Love, Girls' Love, and LGBTQ+ without false positives (e.g. "dragon")
- [x] Wrapped genres and taste badges use canonical genres
