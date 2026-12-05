# TICKET-088: Wrapped Persona, Genres, and Year-over-Year

**Feature:** [FEA-030: Yearly Wrapped](../../features/FEA-030-yearly-wrapped.md)

## Goal
Add the playful and comparative layers that make Wrapped feel personal.

## Scope
- Persona: a deterministic, ordered list of titles the year qualifies for (dominant screen type, binges, streaks, marathon sessions, new finds, rewatches, weekend habits, variety) with always-available fallbacks (The Main Character, The Wildcard). A year never repeats the previous calendar year's title; years resolve oldest-first so every page agrees.
- Music is a soundtrack, not a competitor: it is excluded from the dominant-type share (heavy imported listening would otherwise win every year) and only becomes the title when nothing else was logged.
- Taste badges under the title: one per media type with that year's top genre ("with a soundtrack of Pop", "with a taste for Sci-Fi TV", "with a love of Horror films", "with a knack for Roguelike games", "with a thing for Strategy board games"). The badge for the type the title is about is hidden (e.g. no TV badge for The Binge Captain); music falls back to "with {track} on repeat" when untagged.
- Top genres: rank canonical genres (see FEA-031) on items logged this year by time spent, with episodes rolled up to their show.
- Year-over-year: compare total minutes, sessions, and per-type minutes with the previous calendar year (for the current year, the same 1 Jan to today window of last year), highlighting the biggest-growing type.

## Technical Notes
- Genres come from the signed-in user's provider tag links (`MediaItemTag.userId`): official provider genres plus promoted genre-like keywords, mapped onto the shared vocabulary from FEA-031. Manual tags are excluded.
- Omit the comparison when the previous year has no activity.

## Acceptance Criteria
- [x] Persona selection is deterministic and unit tested, including fallbacks, music exclusion, and no-repeat across consecutive years
- [x] Genres are user-scoped, ranked by time, and unit tested
- [x] Year-over-year deltas are unit tested, including no-prior-data and like-for-like current-year windows
