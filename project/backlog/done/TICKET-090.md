# TICKET-090: Wrapped Entry Points

**Feature:** [FEA-030: Yearly Wrapped](../../features/FEA-030-yearly-wrapped.md)

## Goal
Make Wrapped discoverable at the right time.

## Scope
- Dashboard: during December, when the user has activity this year, show a bold, year-themed "Your {year} Wrapped is here" card (no hover motion) linking to `/wrapped/{year}`.
- Stats: a "Your Wraps" button in the page header linking to `/wrapped`.

## Technical Notes
- The dashboard is cached for five minutes; derive the December flag at request time so the card appears and disappears on time.

## Acceptance Criteria
- [x] Dashboard card appears only in December and only with current-year activity
- [x] Stats page links to Your Wraps
- [x] Entry point logic is unit tested
