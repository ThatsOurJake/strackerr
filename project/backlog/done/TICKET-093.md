# TICKET-093: Wrapped Genre of the Year

**Feature:** [FEA-031: Cross-Type Genres](../../features/FEA-031-cross-type-genres.md)

## Goal
Celebrate the genre that followed the user across media types.

## Scope
- Originally the genre spanning the most media types; superseded by FEA-032 (TICKET-096), which picks the lead genre (top main genre unless the top subgenre had more time) and headlines it "A very {word} year".
- Render a "Genre of the year" section with per-type counts (for example "3 films", "1 show", "2 games").

## Acceptance Criteria
- [x] Selection and the two-type minimum are unit tested
- [x] The section only renders when a qualifying genre exists
