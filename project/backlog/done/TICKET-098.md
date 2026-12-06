# TICKET-098: Assign Show-Level Plays to Episodes

**Feature:** [FEA-033: Convert a Movie into a TV Show](../../features/FEA-033-convert-movie-to-tv-show.md)

## Scope
- `CollectionService.assignShowPlaysForUser` moves plays from a show onto picked episodes, or onto typed season and episode numbers (reusing or creating a skeleton episode).
- A moved play takes the episode's runtime as its duration when the episode has one.
- `GET` and `POST /items/:id/assign-episodes` provide a page with one row per play: episode picker, "Enter season and episode…", or "Not yet".

## Acceptance Criteria
- [x] Plays and episodes outside the show are rejected; invalid season or episode numbers are rejected
- [x] Typed positions reuse existing episodes and create one skeleton per new position
- [x] Partial saves work and report how many plays remain; validation errors re-render the user's choices
