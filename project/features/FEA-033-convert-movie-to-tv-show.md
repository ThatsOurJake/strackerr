# FEA-033: Convert a Movie into a TV Show

## Outcome
A user can fix an item that was logged or imported as a movie but is really a TV show (for example a Netflix series grouped under one title). They convert it in place, identify it as a show, and move each play onto the episode it was, without losing any history.

## Scope
- Add a "Convert to TV show" action to the item edit screen for movies, with a confirmation page that explains what changes.
- Converting changes the item's type to TV show and marks it unidentified. It clears movie-only provider data: canonical provider ids, provider genre/keyword tags, main genre, runtime, and canonical identities on merge redirects that point at the item.
- Converting keeps the title, description, year, artwork, title aliases, importer external aliases, manual tags and all plays. Plays stay attached to the show itself until they are assigned.
- After converting, the user lands on the show page with the Identify panel opened.
- A TV show with plays attached to the show itself shows a banner linking to an "Assign plays" page.
- On that page, each play can be assigned to a synced episode or to a typed season and episode number (a skeleton episode is created when needed), or left for later.
- An assigned play moves to the episode and takes the episode's runtime as its duration. If the episode has no runtime, the play keeps its existing duration.

## Non-Goals
- Converting TV shows to movies, or any other pair of media types.
- API v1 endpoints or importer changes.
- Bulk conversion of several items at once.
- Automatically guessing which episode a play was.

## Dependencies
- FEA-013 and FEA-027 provide the identify flow and user-scoped identities that the converted show reuses.
- FEA-022 provides the item edit screen that hosts the action.
- FEA-026 provides the skeleton-episode model reused for typed season and episode numbers.

## UX Requirements
- The convert action appears only for movies and is never a single click: it opens a confirmation page.
- The confirmation page lists what is cleared and what is kept, and says that plays need assigning afterwards.
- Flash messages report the outcome, for example "Converted X to a TV show. Identify it, then assign its 3 plays to episodes." and "Assigned 2 plays to episodes. 1 still need an episode."
- The assign page lists plays oldest first and supports partial saves. It re-renders the user's choices when validation fails.

## Security Requirements
- All routes are authenticated. State changes use CSRF-protected POST requests.
- Conversion is limited to the signed-in user's own movies. Unknown or foreign ids get a not-found response.
- Assignment is checked on the server: the item must be the user's TV show, each play must belong to the user and sit directly on that show, and each picked episode must belong to that show.
- Each conversion and each assignment save runs in one transaction. A play that changed concurrently aborts the save.

## Tickets
| Ticket | Purpose |
|---|---|
| [TICKET-097](../backlog/done/TICKET-097.md) | Movie to TV show conversion service, confirmation page and redirect to Identify |
| [TICKET-098](../backlog/done/TICKET-098.md) | Assign show-level plays to episodes, with the episode runtime applied |
| [TICKET-099](../backlog/done/TICKET-099.md) | Unassigned-plays banner, feature docs and validation |

## Done Signal
- A mis-imported movie can be converted, identified as a TV show and merged with an existing show if needed, with no plays lost.
- Every converted play can be moved onto the right episode, and its duration then matches the episode runtime.
