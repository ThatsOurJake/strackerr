# TICKET-089: Wrapped Page, Routes, and Animations

**Feature:** [FEA-030: Yearly Wrapped](../../features/FEA-030-yearly-wrapped.md)

## Goal
Render the Wrapped summary as a fun, scrollable year-in-review page.

## Scope
- `GET /wrapped` renders "Your Wraps": one themed card per available year (hours, sessions, top type), with an empty state.
- `GET /wrapped/:year` validates the year, redirects to `/wrapped` when unavailable, and renders `wrapped.hbs`.
- Procedural per-year theme used by the hero, highlight accents, outro, year cards, and dashboard invite:
  - The hero colour steps through the five accents by year, so neighbouring years never match; the remaining accents are shuffled per year.
  - Decorative shapes come from hand-composed layouts (one big shape bleeding off the top-right edge, a medium, a small, and a squiggle or pill) filled with seeded shape kinds, colours, and rotations. They stay clear of the copy, never overlap, never use black or the block's own colour, and are sized relative to their block with container query units.
- Sections: intro, persona with taste badges, big numbers, mix waffle, number one and top five, rhythm, firsts, per-type blocks, Genre of the year (FEA-031), top genres, vs last year, outro linking back to Your Wraps and Stats.
- `public/js/modules/wrapped.js` adds reveal-on-scroll (IntersectionObserver) and count-up numbers.
- Reduced-motion users and no-JS users see the final state immediately.
- Cache the view model per user and year: 15 minutes for the current year, 24 hours for past years.

## Technical Notes
- No inline scripts (CSP `script-src 'self'`).
- Follow `design.md`: `rounded-lg` cards, flat type-accent blocks, `tracking-wide` uppercase labels, `tracking-tight` headings, portrait/square thumbnails with 20% accent fallbacks, type badges, 300ms ease-out motion, no gradients or shadows.

## Acceptance Criteria
- [x] Invalid, future, and unavailable years redirect safely
- [x] Page renders every section only when it has data, with an empty state otherwise
- [x] Animations enhance the page without hiding content when JavaScript is unavailable or reduced motion is set
- [x] Controller behaviour and caching are unit tested
- [x] Theme shapes never overlap, stay clear of the copy, and neighbouring years differ in colour (unit tested for 2000–2100)
