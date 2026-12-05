# TICKET-096: Wrapped Main Genres, Subgenres, and Lead Genre

**Feature:** [FEA-032: Item Main Genres and Subgenres](../../features/FEA-032-item-main-genres-and-subgenres.md)

## Scope
- Wrapped resolves each item's main genre and subgenres exactly as the item page does.
- Top genres rank main genres by time; "Also into" lists top subgenres.
- Lead genre: the top main genre unless the top subgenre had more time (ties go to the main genre). It drives Genre of the year, headlined "A very {word} year" (e.g. LGBTQ+ → "A very queer year"), with per-type counts of items featuring it, and each type's taste badge.

## Acceptance Criteria
- [x] Main/subgenre ranking and the lead rule (including ties) are unit tested
- [x] Genre of the year and taste badges use the lead genre
