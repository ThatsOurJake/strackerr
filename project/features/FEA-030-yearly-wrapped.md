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
  - A duration-appropriate fun fact, chosen deterministically by year from named
    films, franchise marathons, TV references, and music performances. References
    include E.T., Jurassic Park, Back to the Future, Shrek, Star Wars, extended
    Middle-earth films, Scrubs, Doctor Who (2005–2022), Beyoncé, BTS, Taylor Swift,
    and Queen. It stays stable on refresh and may change as the year's total
    unlocks another reference.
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

## Presentation Code
- `src/web/wrapped-view-model.ts` assembles the page and index models.
- `src/web/wrapped-theme.ts` owns accent classes and procedural shape composition.
- `src/web/wrapped-type-blocks.ts` builds per-media highlights.
- `src/web/wrapped-utils.ts` shares date, count, and item presentation helpers.
- `src/web/wrapped-fun-facts.ts` owns the time comparisons and seeded selection.

### Fun-fact Runtime Assumptions
Counts round down to complete screenings or marathons. Catalogued runtimes are
rounded to minutes and vary by edition; approximate comparisons say "about".
Concert-film comparisons use the film's runtime, not the entire live concert.

| Reference | Minutes | Basis |
|---|---:|---|
| Back to the Future trilogy | 343 | Universal's [first film](https://www.universalpicturesathome.com/movies/back-to-the-future), [Part II](https://www.universalpicturesathome.com/movies/back-to-the-future-part-ii), and [Part III](https://www.universalpicturesathome.com/movies/back-to-the-future-part-iii): 116 + 108 + 119 |
| First four Shrek films | 371 | Universal's [Shrek](https://www.universalpicturesathome.com/movies/shrek), [Shrek 2](https://www.universalpicturesathome.com/movies/shrek-2), [Shrek the Third](https://www.universalpicturesathome.com/movies/shrek-the-third), and [Shrek Forever After](https://www.universalpicturesathome.com/movies/shrek-forever-after): 91 + 93 + 93 + 94 |
| Original Star Wars trilogy (Episodes IV–VI) | 379 | Rotten Tomatoes' [A New Hope](https://www.rottentomatoes.com/m/star_wars_episode_iv_a_new_hope), [The Empire Strikes Back](https://www.rottentomatoes.com/m/star_wars_episode_v_the_empire_strikes_back), and [Return of the Jedi](https://www.rottentomatoes.com/m/star_wars_episode_vi_return_of_the_jedi) catalogue listings: 121 + 127 + 131; not a claim about a particular restored cut |
| Extended Lord of the Rings trilogy | 727 | [Apple's linked extended editions](https://itunes.apple.com/lookup?id=430796548,431069862,431020315&country=us), including credits: 726.69 minutes, rounded up; replaces the earlier 686-minute assumption |
| All six extended Hobbit / Lord of the Rings films | 1,260 | [Apple's linked extended editions](https://itunes.apple.com/lookup?id=709398213,907987873,1035079988,430796548,431069862,431020315&country=us), including credits: 1,259.80 minutes, rounded up |
| Doctor Who (2005–2022) | 8,601 | Sum of the [BBC iPlayer series 1–13 listings](https://www.bbc.co.uk/iplayer/episodes/b006q2x0/doctor-who-20052022): 175 full-length episodes, including specials; excludes the two listed mini-prequels, classic Doctor Who, and the later relaunch |
| Beyoncé's Homecoming film | 137 | [Rotten Tomatoes](https://www.rottentomatoes.com/m/homecoming_a_film_by_beyonce) |
| BTS: Yet to Come in Cinemas | 104 | [Rotten Tomatoes](https://www.rottentomatoes.com/m/bts_yet_to_come_in_cinemas), cinematic cut |
| Taylor Swift's Eras Tour film | 168 | [Rotten Tomatoes](https://www.rottentomatoes.com/m/taylor_swift_the_eras_tour), theatrical listing; not the longer streaming editions |
| Queen's 1985 Live Aid set | 21 | [uDiscoverMusic](https://www.udiscovermusic.com/stories/queen-live-aid-concert-performance/), main Wembley set, excluding the later encore |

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
