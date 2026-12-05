# TICKET-086: Expose Canonical Provider Ids on Media Reads

**Feature:** [FEA-023: API Item Resolution, Activity Routes, and Manual Identification](../../features/FEA-023-api-item-resolution-activity-routes-and-manual-identification.md)

## Goal
Let API clients learn which metadata provider identity an item was identified with (for example to fetch a TMDB episode list for a show identified in the app), since canonical ids are not external aliases and were not readable through the API.

## Scope
- Add `MediaService.listExternalIdsForUser(mediaItemId, userId)` returning the user's `MediaExternalId` rows for the item.
- Return them as optional `externalIds: [{ provider, id }]` on `GET /api/v1/media/{mediaItemId}` only, so other media responses keep their existing cost.

## Acceptance Criteria
- [x] `GET /api/v1/media/{mediaItemId}` returns `externalIds` scoped to the authenticated user
- [x] Swagger documents the optional field
- [x] Type checks and unit tests pass
