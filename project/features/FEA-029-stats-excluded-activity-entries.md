# FEA-029: Stats-Excluded Activity Entries

## Outcome
Importer clients can backfill activity that has no trustworthy timestamp (for example lifetime Steam playtime recorded before tracking began) without distorting stats, recaps, or nostalgia insights. Such entries stay visible in activity history but are ignored by every stats calculation.

## Scope
- Add a persisted `excludeFromStats` boolean (default `false`) to activity log entries.
- Accept an optional `excludeFromStats` field on every `POST /api/v1/activity/*` route and echo it in created and listed activity responses.
- Exclude flagged entries from the stats page, the API v1 stats endpoint, prior-years weekly insights, and the nostalgia deep dive.
- Keep flagged entries in history, dashboard, item activity lists, and API activity listings.

## Non-Goals
- UI controls for toggling the flag on existing entries.
- Bulk-updating existing entries.

## Dependencies
- FEA-023 provides the activity API routes.
- FEA-020 and FEA-021 provide the stats and nostalgia insights that must honour the flag.

## Tickets
| Ticket | Purpose |
|---|---|
| [TICKET-085](../backlog/done/TICKET-085.md) | Persist `excludeFromStats` on log entries, accept it through the activity API, and filter it from stats |

## Done Signal
- An importer can log an entry with `excludeFromStats: true` and it appears in history but not in any stats, recap, or nostalgia totals.
