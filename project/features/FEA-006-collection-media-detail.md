# FEA-006: Collection and Media Detail

## Outcome
Users can browse their logged media collection and inspect a single media item's metadata, personal stats, and history.

## Scope
- Collection browser with media type filters.
- Alphabetical sidebar and unidentified-item filter.
- Per-item detail pages for movies, TV shows, games, board games, and music tracks.
- TV show detail view with seasons and episodes.
- Watched episode rows show the latest watch date, episode watch count, and total
  duration. A keyboard-accessible disclosure opens watch history, newest first:
  the latest three entries show dates and durations, with older watches behind a
  second disclosure. Watch notes are not displayed. Unwatched episodes have no
  history disclosure. Episode watches remain separate from whole-show rewatches.
- TV detail shows "Rewatched times" for the whole show, excluding the first viewing.
  Each viewing requires at least 75% (rounded up) of cached episodes in every regular
  season to have that many logged watches. Specials (Season 0) and episodes without
  a season number are excluded. Rewatching only some seasons does not count.
  Missing catalog episodes cannot be inferred; counts use the currently cached catalog.

## Dependencies
- FEA-002 provides media and log data.
- FEA-004 provides the shared layout and search patterns.
- FEA-009 enriches TV show detail pages after provider identification.

## Implementation
[CollectionService](../../src/modules/collection/collection.service.ts) is the
public entry point. The collection module separates
[queries](../../src/modules/collection/collection.queries.ts),
[item edits and removal](../../src/modules/collection/collection-item.operations.ts),
[merges](../../src/modules/collection/collection-merge.operations.ts), and
[TV corrections](../../src/modules/collection/collection-tv.operations.ts).

## Tickets
| Ticket | Purpose |
|---|---|
| [TICKET-014](../backlog/done/TICKET-014.md) | Collection browser |
| [TICKET-015](../backlog/done/TICKET-015.md) | Media item detail page |

## Done Signal
- Collection lists and detail pages are user-scoped.
- Identified and unidentified media both render cleanly.
