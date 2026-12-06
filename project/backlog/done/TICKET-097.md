# TICKET-097: Movie to TV Show Conversion

**Feature:** [FEA-033: Convert a Movie into a TV Show](../../features/FEA-033-convert-movie-to-tv-show.md)

## Scope
- `CollectionService.convertMovieToTvShowForUser` changes the type to TV show in one transaction, marks the item unidentified and clears movie provider data. Plays are kept.
- The edit screen shows a "Convert to TV show" section for movies. `GET /items/:id/convert` shows the confirmation page and `POST /items/:id/convert` converts.
- After converting, the user is redirected to the item page with `identify=1`, which opens the Identify panel automatically.

## Acceptance Criteria
- [x] Conversion clears provider ids, provider tags, main genre, runtime and canonical merge-redirect identities, and keeps plays
- [x] Items that aren't movies, and items owned by other users, are rejected
- [x] The redirect opens the Identify panel on the converted show
