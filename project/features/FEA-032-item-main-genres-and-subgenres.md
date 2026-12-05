# FEA-032: Item Main Genres and Subgenres

## Outcome
Every item has one main genre and a set of subgenres. The main genre defaults to the provider's first genre and can be overridden on the edit screen; subgenres are the item's other genres plus genre-like themes promoted from tags (for example LGBTQ+). Item pages show them, and Wrapped weighs main genres against subgenres.

## Scope
- Store each provider genre's position (`MediaItemTag.genreRank`, 0 = provider's main) on identify and refetch; a migration backfills it from the order the links were created in.
- Optional per-item override (`MediaItem.mainGenre`, a canonical genre name) set on the edit screen; overrides that stop matching the item's genres are ignored.
- Item page: up to five genre chips: the main genre (highlighted) plus up to four subgenres picked with the item id as a seed, so the same ones always show.
- Edit screen: a Genres section to keep the provider's main genre or pick another, showing which provider tags each genre came from; the tag list is grouped into provider genres, provider keywords, and manual tags, with each provider tag's genre mapping.
- Every canonical genre maps to a Lucide icon (fallback: tag), shown on item page genre pills, the edit screen, and Wrapped genre lists, "Also into" chips, and Genre of the year.
- Wrapped: top main genres, an "Also into" list of top subgenres, and a lead genre (the top main genre unless the top subgenre had more time) that drives Genre of the year ("A very queer year") and taste badges.
- Stats: rank the top five combined main genres and subgenres across all media for the
  selected period, split by media type and compared with the previous period, using the
  same item classification and vocabulary as Wrapped.

## Dependencies
- FEA-031 provides provider genres, the shared vocabulary, and promoted keyword themes.
- FEA-030 provides Wrapped.

## Tickets
| Ticket | Purpose |
|---|---|
| [TICKET-094](../backlog/done/TICKET-094.md) | Provider genre order, main genre resolution, and user override |
| [TICKET-095](../backlog/done/TICKET-095.md) | Item page genre chips and grouped edit screen |
| [TICKET-096](../backlog/done/TICKET-096.md) | Wrapped main genres, subgenres, and lead genre |

## Done Signal
- Item pages show a main genre and subgenres, the edit screen explains and lets you change them, and Wrapped can headline a year by a subgenre such as LGBTQ+.
