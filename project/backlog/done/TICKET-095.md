# TICKET-095: Item Page Genres and Grouped Edit Screen

**Feature:** [FEA-032: Item Main Genres and Subgenres](../../features/FEA-032-item-main-genres-and-subgenres.md)

## Scope
- Item page header shows up to five genre chips: the main genre (highlighted) plus up to four subgenres picked with a seed from the item id.
- Edit screen Genres section: keep the provider's main genre or pick another, with "Main", "Subgenre", and "provider's main" labels and the source tags for each genre.
- Genre icons: a Lucide icon per canonical genre (`genreIcon`, falling back to a tag), shown on item page pills, edit screen genre rows, and Wrapped genre lists, "Also into" chips, and Genre of the year.
- Edit screen tag list grouped into provider genres, provider keywords, and manual tags; provider rows show their genre mapping. Remove behaviour is unchanged.

## Acceptance Criteria
- [x] Displayed genres are capped at five and stable for an item
- [x] Edit view model exposes genres, provider main, and grouped tags with mappings
- [x] Every mapped genre icon exists in the vendored Lucide build
