# FEA-031: Cross-Type Genres

## Outcome
Genres become a first-class, comparable signal across TV, films, games, board games, and music. Provider genres are stored separately from keywords and mechanics, mapped onto one shared vocabulary, and power Wrapped's top genres, taste badges, and a new cross-media "Genre of the year".

## Scope
- Providers report their official genre vocabulary separately from tags: TMDB genres, IGDB genres and themes, AniList genres, BoardGameGeek categories, and MusicBrainz genres. Keywords, community tags, and mechanics stay as tags only.
- Provider tag links record whether they are a genre (`MediaItemTag.isGenre`), set on identify and refetch.
- A migration backfills existing provider links against each provider's fixed official genre list (no network refetch needed).
- A shared genre vocabulary maps provider names onto canonical genres (for example TMDB "Sci-Fi & Fantasy", TMDB "Science Fiction", IGDB "Science fiction", and BGG "Space Exploration" all become "Sci-Fi"), drops genres that say nothing about taste, groups MusicBrainz genres into families, and promotes genre-like keywords (Boys' Love, Girls' Love, LGBTQ+) to genres.
- Wrapped uses canonical genres only, and adds a "Genre of the year" section for the genre spanning the most media types.
- The provider search API exposes `genres` alongside `tags`.

## Non-Goals
- Editing the vocabulary from the UI.
- Using genres outside Wrapped (collection filters, stats page) in this feature.

## Dependencies
- FEA-027 provides user-scoped provider tags and identify/refetch.
- FEA-030 provides Wrapped genres and taste badges.

## Tickets
| Ticket | Purpose |
|---|---|
| [TICKET-091](../backlog/done/TICKET-091.md) | Store provider genres separately from tags, with a backfill migration |
| [TICKET-092](../backlog/done/TICKET-092.md) | Shared cross-type genre vocabulary used by Wrapped |
| [TICKET-093](../backlog/done/TICKET-093.md) | Wrapped "Genre of the year" section |

## Done Signal
- Wrapped genres read like "Sci-Fi" or "Pop" rather than keywords such as "based on novel or book", and the same genre lines up across media types.
