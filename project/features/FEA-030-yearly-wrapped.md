# FEA-030: Yearly Wrapped

## Outcome
Every December the dashboard invites users into a "Wrapped" year-in-review: a bold, celebratory, scrollable page that turns the year's activity into fun stats for every media type, a playful persona, rhythm and streak highlights, firsts, top genres, and a comparison with the previous year. Every year's Wrapped stays reachable all year from a "Your Wraps" page linked from Stats.

## Scope
- A dedicated `/wrapped/:year` page rendered server-side as a single long scroll of full-width, accent-coloured sections, progressively enhanced with reveal-on-scroll and count-up animations.
- The current year's Wrapped unlocks on 1 December and covers 1 January to today (it keeps updating as new activity is logged). Earlier years cover the full calendar year and are available whenever the user has activity in them.
- A December-only dashboard entry card linking to the current year's Wrapped.
- A "Your Wraps" button on Stats that opens `/wrapped`, a page with one card per available year.
- Each year gets a procedural theme seeded from the year (accent colours that differ between neighbouring years, plus composed decorative shapes), shared by its card, its Wrapped page, and the December dashboard invite, so no per-year design work is needed.
- Stats included when data exists:
  - Headline totals: time, sessions, active days.
  - Media mix waffle chart.
  - Rhythm: longest daily streak, busiest day, busiest month, favourite weekday, monthly bars.
  - Firsts: first entry of the year, new discoveries vs returning favourites, top new discovery.
  - Per-type highlights for TV, movies, games, board games, and music.
  - Whole-show TV rewatches completed during the year, also surfaced for the selected
    Stats period. A rewatch requires 75% (rounded up) of cached episodes in every
    regular season to have another watch; the first viewing and specials are excluded.
    Full eligible history determines watch layers, and completion is dated when the
    last season reaches its threshold. Stats-excluded entries do not contribute.
  - Top genres and a cross-media Genre of the year, from canonical genres (FEA-031).
  - Year-over-year comparison with the previous year.
  - A deterministic, plain-English persona title derived from the year's habits that never repeats the previous year's title, plus per-type taste badges (top genre per type, e.g. "with a soundtrack of Pop") that skip the type the title is about.

## Non-Goals
- Shareable or downloadable summary images (possible follow-up).
- Time-of-day insights (imported entries frequently carry placeholder times).
- Artist-level music insights (the catalog has no artist field).

## Dependencies
- FEA-005 and FEA-020 provide the stats module, dashboard, and stats page entry surfaces.
- FEA-029 defines `excludeFromStats`; Wrapped must ignore flagged entries.

## UX Requirements
- The page must feel celebratory: oversized Outfit display numbers, full-bleed flat type-accent colour blocks, staggered reveals. Follow `design.md`: no gradients or drop shadows.
- Everything is readable without JavaScript; animations are enhancements only and are disabled for `prefers-reduced-motion`.
- Sections without data are omitted rather than shown empty; a year with no activity shows a friendly empty state.
- Works on mobile widths without horizontal scrolling.

## Security Requirements
- All Wrapped data is scoped to the signed-in user and requires authentication.
- The `:year` route parameter is validated; invalid or unavailable years redirect safely.
- Cached Wrapped models are user-scoped so activity changes invalidate them.

## Tickets
| Ticket | Purpose |
|---|---|
| [TICKET-087](../backlog/done/TICKET-087.md) | Wrapped stats engine: totals, mix, rhythm, firsts, and per-type highlights |
| [TICKET-088](../backlog/done/TICKET-088.md) | Wrapped persona, top genres, and year-over-year comparison |
| [TICKET-089](../backlog/done/TICKET-089.md) | Wrapped page, routes, gating, caching, and scroll animations |
| [TICKET-090](../backlog/done/TICKET-090.md) | December dashboard entry card and Stats "Your Wraps" button |

## Done Signal
- In December the dashboard shows a Wrapped card that opens a fun, animated year-in-review of the user's activity.
- "Your Wraps" lists every available year with a distinct procedural look, and past years render correctly for historical data.
