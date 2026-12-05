# TICKET-087: Wrapped Stats Engine

**Feature:** [FEA-030: Yearly Wrapped](../../features/FEA-030-yearly-wrapped.md)

## Goal
Compute a complete, typed Wrapped summary for a user and year from their activity entries.

## Scope
- Add pure calculation functions in `src/modules/stats/wrapped.calculations.ts`.
- Add `WrappedService` in the stats module exposing `buildWrapped(userId, year, now)`, `yearOverviews(userId, now)` (Your Wraps cards), `availableYears(userId, now)`, and `hasActivityInYear(userId, year, now)` (dashboard invite).
- Totals: minutes, sessions, active days, distinct items.
- Media mix by chart series (movie, tv, game, boardgame, music).
- Rhythm: longest consecutive-day streak with dates, busiest day, busiest month, favourite weekday, minutes per month.
- Firsts: first entry of the year, count of new discoveries (first ever logged this year) vs returning favourites, top new discovery.
- Per-type highlights:
  - TV: episodes, distinct shows, top shows, biggest single-day binge.
  - Movies: count, rewatches, favourite release decade, oldest film.
  - Games: top games, platform split, longest session.
  - Board games: plays, win rate, most played, favourite player count.
  - Music: tracks played, most-repeated track.

## Technical Notes
- Load the user's history up to the end of the requested window in one `ActivityService.findByUser` query; stats use only entries without `excludeFromStats`, while stats-excluded backfills still count as "seen before" for new-vs-returning.
- TV episodes roll up to their parent show, matching existing top-item behaviour.
- The current year is capped at `now`; earlier years use the full calendar year.
- Use local calendar days, consistent with `StatsService`.

## Acceptance Criteria
- [x] Wrapped summary is scoped to the user and requested year and ignores stats-excluded entries
- [x] Streak, busiest day/month, weekday, firsts, and per-type calculations are unit tested
- [x] `availableYears` returns past years with activity plus the current year from December
