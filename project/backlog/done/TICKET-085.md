# TICKET-085: Exclude Activity Entries From Stats

**Feature:** [FEA-029: Stats-Excluded Activity Entries](../../features/FEA-029-stats-excluded-activity-entries.md)

## Goal
Allow API clients to flag backfilled activity entries so they are kept in history but ignored by stats.

## Scope
- Add `LogEntry.excludeFromStats Boolean @default(false)` with a migration.
- Add optional `excludeFromStats` to `BaseCreateActivityDto` so every activity route accepts it.
- Return `excludeFromStats` in created and listed API activity responses.
- Add an `excludeStatsExcluded` filter to `ActivityService.findByUser` and use it from `StatsService` and the API v1 stats endpoint.

## Acceptance Criteria
- [x] The migration adds a non-null column defaulting to `false`
- [x] All activity routes accept and persist `excludeFromStats`
- [x] Stats page, API stats, weekly insights, and nostalgia deep dive ignore flagged entries
- [x] History, dashboard, and activity listings still include flagged entries
- [x] Swagger documents the new request and response field
- [x] Type checks, lint, and unit tests pass
