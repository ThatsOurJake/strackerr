import { MediaType } from "@prisma/client";
import { createActivityEntry } from "../../test-utils/activity-entry.factory";
import {
  buildPersonaInput,
  calculateBoardGameHighlights,
  calculateFirsts,
  calculateGameHighlights,
  calculateGenreOfYear,
  calculateGenres,
  calculateLeadGenre,
  calculateSubgenres,
  calculateMix,
  calculateMovieHighlights,
  calculateRhythm,
  calculateTypeTastes,
  calculateTotals,
  calculateTvHighlights,
  calculateYearComparison,
  choosePersona,
  longestStreak,
  type WrappedPersonaInput,
} from "./wrapped.calculations";

const episode = (id: string, show: string, loggedAt: Date, duration = 45) =>
  createActivityEntry(id, MediaType.TV_EPISODE, {
    loggedAt,
    duration,
    parentId: `show-${show}`,
    parentTitle: show,
  });

describe("wrapped calculations", () => {
  it("totals minutes, sessions, active days, and rolled-up distinct items", () => {
    const totals = calculateTotals([
      episode("e1", "Severance", new Date(2026, 0, 3, 20)),
      episode("e2", "Severance", new Date(2026, 0, 3, 21)),
      createActivityEntry("m1", MediaType.MOVIE, { loggedAt: new Date(2026, 1, 1), duration: 120 }),
    ]);

    expect(totals).toEqual({ minutes: 210, sessions: 3, activeDays: 2, distinctItems: 2 });
  });

  it("orders the media mix by minutes and includes only active types", () => {
    const mix = calculateMix([
      createActivityEntry("m1", MediaType.MOVIE, { duration: 100 }),
      createActivityEntry("g1", MediaType.GAME, { duration: 300 }),
      createActivityEntry("g2", MediaType.GAME, { duration: 60 }),
    ]);

    expect(mix.map((slice) => [slice.key, slice.minutes, slice.sessions])).toEqual([
      ["game", 360, 2],
      ["movie", 100, 1],
    ]);
  });

  describe("longestStreak", () => {
    it("finds the longest run of consecutive active days, keeping the earliest on ties", () => {
      const streak = longestStreak([
        createActivityEntry("a", MediaType.GAME, { loggedAt: new Date(2026, 0, 1) }),
        createActivityEntry("b", MediaType.GAME, { loggedAt: new Date(2026, 0, 2) }),
        createActivityEntry("b2", MediaType.GAME, { loggedAt: new Date(2026, 0, 2, 22) }),
        createActivityEntry("c", MediaType.GAME, { loggedAt: new Date(2026, 1, 27) }),
        createActivityEntry("d", MediaType.GAME, { loggedAt: new Date(2026, 1, 28) }),
        createActivityEntry("e", MediaType.GAME, { loggedAt: new Date(2026, 2, 1) }),
        createActivityEntry("f", MediaType.GAME, { loggedAt: new Date(2026, 5, 1) }),
        createActivityEntry("g", MediaType.GAME, { loggedAt: new Date(2026, 5, 2) }),
        createActivityEntry("h", MediaType.GAME, { loggedAt: new Date(2026, 5, 3) }),
      ]);

      expect(streak).toEqual({ days: 3, from: new Date(2026, 1, 27), to: new Date(2026, 2, 1) });
    });

    it("spans daylight-saving changes and returns null without entries", () => {
      const streak = longestStreak([
        createActivityEntry("a", MediaType.GAME, { loggedAt: new Date(2026, 2, 28, 23) }),
        createActivityEntry("b", MediaType.GAME, { loggedAt: new Date(2026, 2, 29, 1) }),
        createActivityEntry("c", MediaType.GAME, { loggedAt: new Date(2026, 2, 30, 0, 30) }),
      ]);

      expect(streak?.days).toBe(3);
      expect(longestStreak([])).toBeNull();
    });
  });

  it("finds the busiest day, month, and favourite Monday-based weekday", () => {
    const rhythm = calculateRhythm([
      createActivityEntry("a", MediaType.GAME, { loggedAt: new Date(2026, 2, 7, 10), duration: 60 }),
      createActivityEntry("b", MediaType.GAME, { loggedAt: new Date(2026, 2, 7, 18), duration: 90 }),
      createActivityEntry("c", MediaType.GAME, { loggedAt: new Date(2026, 4, 4), duration: 100 }),
      createActivityEntry("d", MediaType.GAME, { loggedAt: new Date(2026, 4, 11), duration: 100 }),
    ]);

    expect(rhythm.busiestDay).toEqual({ date: new Date(2026, 2, 7), minutes: 150, sessions: 2 });
    expect(rhythm.busiestMonth).toEqual({ month: 4, minutes: 200, sessions: 2 });
    expect(rhythm.favouriteWeekday).toEqual({ weekday: 0, minutes: 200, sessions: 2 });
    expect(rhythm.monthlyMinutes[2]).toBe(150);
    expect(rhythm.monthlyMinutes[4]).toBe(200);
  });

  it("splits new discoveries from returning favourites using rolled-up items", () => {
    const firsts = calculateFirsts(
      [
        episode("e1", "Returning Show", new Date(2026, 0, 5)),
        createActivityEntry("g1", MediaType.GAME, {
          mediaItemId: "new-game",
          title: "New Game",
          loggedAt: new Date(2026, 0, 2),
          duration: 200,
        }),
        createActivityEntry("g2", MediaType.GAME, {
          mediaItemId: "new-game",
          title: "New Game",
          loggedAt: new Date(2026, 0, 9),
          duration: 100,
        }),
        createActivityEntry("m1", MediaType.MOVIE, { mediaItemId: "new-movie", duration: 90 }),
      ],
      new Set(["show-Returning Show"]),
    );

    expect(firsts.firstEntry?.item.title).toBe("New Game");
    expect(firsts.newCount).toBe(2);
    expect(firsts.returningCount).toBe(1);
    expect(firsts.topNewDiscovery).toMatchObject({ item: { id: "new-game" }, minutes: 300, sessions: 2 });
  });

  it("finds TV totals, top shows, and the biggest single-day binge", () => {
    const tv = calculateTvHighlights([
      episode("a1", "Andor", new Date(2026, 3, 1, 19)),
      episode("a2", "Andor", new Date(2026, 3, 1, 20)),
      episode("a3", "Andor", new Date(2026, 3, 1, 21)),
      episode("b1", "Bluey", new Date(2026, 3, 1, 9), 7),
      episode("b2", "Bluey", new Date(2026, 3, 2, 9), 7),
      createActivityEntry("m1", MediaType.MOVIE, { duration: 120 }),
    ]);

    expect(tv).toMatchObject({ minutes: 149, episodes: 5, shows: 2 });
    expect(tv?.topShows.map((show) => show.item.title)).toEqual(["Andor", "Bluey"]);
    expect(tv?.biggestBinge).toMatchObject({ item: { title: "Andor" }, episodes: 3, date: new Date(2026, 3, 1) });
  });

  it("omits a TV binge when no show had more than one episode on a day", () => {
    const tv = calculateTvHighlights([episode("a1", "Andor", new Date(2026, 3, 1))]);

    expect(tv?.biggestBinge).toBeNull();
    expect(calculateTvHighlights([])).toBeNull();
  });

  it("finds movie rewatches, favourite decade, and oldest film", () => {
    const movies = calculateMovieHighlights([
      createActivityEntry("m1", MediaType.MOVIE, { mediaItemId: "alien", title: "Alien", year: 1979, duration: 117 }),
      createActivityEntry("m2", MediaType.MOVIE, { mediaItemId: "alien", title: "Alien", year: 1979, duration: 117 }),
      createActivityEntry("m3", MediaType.MOVIE, { mediaItemId: "heat", title: "Heat", year: 1995, duration: 170 }),
      createActivityEntry("m4", MediaType.MOVIE, { mediaItemId: "fargo", title: "Fargo", year: 1996, duration: 98 }),
      createActivityEntry("m5", MediaType.MOVIE, { mediaItemId: "unknown", title: "Unknown", duration: 90 }),
    ]);

    expect(movies).toMatchObject({ watches: 5, movies: 4, favouriteDecade: { decade: 1990, movies: 2 } });
    expect(movies?.rewatches.map((movie) => [movie.item.title, movie.sessions])).toEqual([["Alien", 2]]);
    expect(movies?.oldestMovie?.title).toBe("Alien");
  });

  it("splits game time by platform and finds the longest session", () => {
    const games = calculateGameHighlights([
      createActivityEntry("g1", MediaType.GAME, { platform: "PC", duration: 120, loggedAt: new Date(2026, 1, 1) }),
      createActivityEntry("g2", MediaType.GAME, { platform: "pc", duration: 60 }),
      createActivityEntry("g3", MediaType.GAME, { platform: "Switch", duration: 240, loggedAt: new Date(2026, 1, 2) }),
      createActivityEntry("g4", MediaType.GAME, { platform: null, duration: 30 }),
    ]);

    expect(games?.platforms).toEqual([
      { name: "Switch", minutes: 240, sessions: 1 },
      { name: "PC", minutes: 180, sessions: 2 },
    ]);
    expect(games?.longestSession).toMatchObject({ minutes: 240, date: new Date(2026, 1, 2) });
  });

  it("calculates board game win rate and favourite player count", () => {
    const boardGames = calculateBoardGameHighlights([
      createActivityEntry("b1", MediaType.BOARD_GAME, { won: true, playerCount: 4 }),
      createActivityEntry("b2", MediaType.BOARD_GAME, { won: false, playerCount: 2 }),
      createActivityEntry("b3", MediaType.BOARD_GAME, { won: true, playerCount: 4 }),
      createActivityEntry("b4", MediaType.BOARD_GAME, { won: null, playerCount: null }),
    ]);

    expect(boardGames).toMatchObject({
      plays: 4,
      wins: 2,
      losses: 1,
      winRate: 67,
      favouritePlayerCount: { players: 4, plays: 2 },
    });
  });

  describe("main genres and subgenres", () => {
    const entries = [
      episode("e1", "Heartstopper", new Date(2026, 0, 1), 30),
      episode("e2", "Heartstopper", new Date(2026, 0, 2), 30),
      episode("e3", "Severance", new Date(2026, 0, 3), 50),
      createActivityEntry("m1", MediaType.MOVIE, { mediaItemId: "alien", duration: 117 }),
      createActivityEntry("g1", MediaType.GAME, { mediaItemId: "hades", duration: 40 }),
    ];
    const itemGenres = new Map([
      ["show-Heartstopper", { main: "Drama", subgenres: ["LGBTQ+", "Romance"] }],
      ["show-Severance", { main: "Drama", subgenres: ["Mystery", "Sci-Fi"] }],
      ["alien", { main: "Horror", subgenres: ["Sci-Fi"] }],
      ["hades", { main: "RPG", subgenres: ["LGBTQ+"] }],
    ]);

    it("ranks main genres and subgenres separately by time, with rolled-up items", () => {
      expect(calculateGenres(entries, itemGenres)).toEqual([
        { name: "Horror", minutes: 117, items: 1 },
        { name: "Drama", minutes: 110, items: 2 },
        { name: "RPG", minutes: 40, items: 1 },
      ]);
      expect(calculateSubgenres(entries, itemGenres, 2)).toEqual([
        { name: "Sci-Fi", minutes: 167, items: 2 },
        { name: "LGBTQ+", minutes: 100, items: 2 },
      ]);
    });

    it("leads with the top main genre unless the top subgenre had more time", () => {
      expect(calculateLeadGenre(entries, itemGenres)).toEqual({ name: "Sci-Fi", minutes: 167, items: 2, kind: "subgenre" });
      expect(calculateLeadGenre(entries.slice(0, 2), itemGenres)).toEqual({ name: "Drama", minutes: 60, items: 1, kind: "main" });
      expect(calculateLeadGenre(entries, new Map())).toBeNull();
    });

    it("makes the lead genre the genre of the year, counting items that feature it per type", () => {
      expect(calculateGenreOfYear(entries, itemGenres)).toEqual({
        name: "Sci-Fi",
        kind: "subgenre",
        minutes: 167,
        items: 2,
        byType: [
          { key: "movie", items: 1 },
          { key: "tv", items: 1 },
        ],
      });
      expect(calculateGenreOfYear(entries, new Map())).toBeNull();
    });
  });

  describe("calculateYearComparison", () => {
    it("reports deltas and the biggest-growing type", () => {
      const comparison = calculateYearComparison(
        [
          createActivityEntry("g1", MediaType.GAME, { duration: 600 }),
          createActivityEntry("m1", MediaType.MOVIE, { duration: 100 }),
        ],
        [
          createActivityEntry("g0", MediaType.GAME, { duration: 200 }),
          createActivityEntry("m0", MediaType.MOVIE, { duration: 150 }),
          createActivityEntry("m00", MediaType.MOVIE, { duration: 150 }),
        ],
        2025,
      );

      expect(comparison).toEqual({
        previousYear: 2025,
        previousMinutes: 500,
        previousSessions: 3,
        minutesDelta: 200,
        minutesDeltaPercent: 40,
        sessionsDelta: -1,
        biggestGrowth: { key: "game", label: "Games", minutesDelta: 400 },
      });
    });

    it("returns null without previous-year activity", () => {
      expect(calculateYearComparison([createActivityEntry("g", MediaType.GAME)], [], 2025)).toBeNull();
    });
  });

  describe("persona", () => {
    const slice = (key: "movie" | "tv" | "game" | "boardgame" | "music", minutes: number, sessions = 1) => ({
      key,
      label: key,
      color: "#000",
      minutes,
      sessions,
    });
    const input = (overrides: Partial<WrappedPersonaInput>): WrappedPersonaInput => ({
      mix: [],
      longestStreakDays: 0,
      biggestBingeEpisodes: 0,
      newItemShare: null,
      favouriteWeekday: null,
      movieRewatches: 0,
      longestGameSessionMinutes: 0,
      ...overrides,
    });

    it.each([
      [input({ mix: [slice("tv", 800), slice("movie", 200)], biggestBingeEpisodes: 6 }), "binge-captain"],
      [input({ mix: [slice("tv", 800), slice("movie", 200)], biggestBingeEpisodes: 2 }), "box-set-boss"],
      [input({ mix: [slice("movie", 600), slice("game", 400)], longestStreakDays: 40 }), "film-buff"],
      [input({ mix: [slice("game", 900)] }), "controller-champion"],
      [input({ mix: [slice("boardgame", 0, 5), slice("music", 0, 9)] }), "tabletop-tactician"],
      [input({ mix: [slice("tv", 300), slice("game", 400), slice("movie", 300)], longestStreakDays: 30 }), "unstoppable"],
      [input({ mix: [slice("tv", 450), slice("game", 450), slice("movie", 100)], longestGameSessionMinutes: 300 }), "marathon-gamer"],
      [input({ mix: [slice("tv", 450), slice("game", 450), slice("movie", 100)], newItemShare: 0.7 }), "explorer"],
      [input({ mix: [slice("tv", 450), slice("game", 450), slice("movie", 100)], movieRewatches: 2 }), "comfort-watcher"],
      [input({ mix: [slice("tv", 450), slice("game", 450), slice("movie", 100)], favouriteWeekday: 6 }), "weekend-warrior"],
      [input({ mix: [slice("tv", 400), slice("game", 400), slice("movie", 200)] }), "all-rounder"],
      [input({ mix: [slice("tv", 450), slice("game", 450), slice("movie", 100)] }), "main-character"],
      [input({ mix: [slice("music", 900, 300)] }), "music-lover"],
    ])("chooses the expected persona %#", (personaInput, expected) => {
      expect(choosePersona(personaInput).key).toBe(expected);
    });

    it("never lets heavy music listening take over a screen-time persona", () => {
      const persona = choosePersona(input({ mix: [slice("music", 50_000, 9_000), slice("tv", 600, 12)] }));

      expect(persona).toMatchObject({ key: "box-set-boss", seriesKey: "tv" });
    });

    it("skips last year's title and falls back to an always-available one", () => {
      const tvYear = input({ mix: [slice("tv", 800)], biggestBingeEpisodes: 6 });

      expect(choosePersona(tvYear, "binge-captain").key).toBe("box-set-boss");
      expect(choosePersona(input({ mix: [slice("game", 10)] }), "controller-champion").key).toBe("main-character");
      expect(choosePersona(input({ mix: [slice("tv", 450), slice("game", 450), slice("movie", 100)] }), "main-character").key)
        .toBe("wildcard");
    });

    it("builds persona inputs from entries", () => {
      const personaInput = buildPersonaInput(
        [
          createActivityEntry("g1", MediaType.GAME, { mediaItemId: "g", duration: 300, loggedAt: new Date(2026, 0, 3) }),
          createActivityEntry("m1", MediaType.MOVIE, { mediaItemId: "m", duration: 100, loggedAt: new Date(2026, 0, 4) }),
          createActivityEntry("m2", MediaType.MOVIE, { mediaItemId: "m", duration: 100, loggedAt: new Date(2026, 0, 5) }),
        ],
        new Set(),
      );

      expect(personaInput).toMatchObject({
        longestStreakDays: 3,
        newItemShare: null,
        favouriteWeekday: 5,
        movieRewatches: 1,
        longestGameSessionMinutes: 300,
      });
    });
  });

  it("finds the top genre and most-played item per type, music first", () => {
    const entries = [
      createActivityEntry("g1", MediaType.GAME, { mediaItemId: "hades", title: "Hades", duration: 90 }),
      createActivityEntry("t1", MediaType.MUSIC_TRACK, { mediaItemId: "track-a", title: "Track A" }),
      createActivityEntry("t2", MediaType.MUSIC_TRACK, { mediaItemId: "track-a", title: "Track A" }),
      createActivityEntry("t3", MediaType.MUSIC_TRACK, { mediaItemId: "track-b", title: "Track B" }),
    ];

    const itemGenres = new Map([
      ["track-b", { main: "Electronic", subgenres: [] }],
      ["hades", { main: "RPG", subgenres: ["LGBTQ+", "Fantasy"] }],
    ]);

    expect(calculateTypeTastes(entries, itemGenres)).toEqual([
      { key: "music", genre: "Electronic", topItem: { title: "Track A", plays: 2 } },
      { key: "game", genre: "RPG", topItem: { title: "Hades", plays: 1 } },
    ]);
    expect(calculateTypeTastes(entries, new Map())[0].genre).toBeNull();
  });
});
