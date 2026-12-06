import { MediaType } from "@prisma/client";
import {
  buildPersonaInput,
  calculateFirsts,
  calculateMix,
  calculateRhythm,
  calculateTotals,
  calculateTypeHighlights,
  calculateYearComparison,
  choosePersona,
  rankItems,
} from "../modules/stats/wrapped.calculations";
import type { WrappedSummary } from "../modules/stats/wrapped.service";
import { createActivityEntry } from "../test-utils/activity-entry.factory";
import { buildWaffleCells, buildWrappedTheme, buildWrappedViewModel, SHAPE_FRAME } from "./wrapped-view-model";

const summaryFor = (
  entries: ReturnType<typeof createActivityEntry>[],
  previous: ReturnType<typeof createActivityEntry>[] = [],
): WrappedSummary => {
  const mix = calculateMix(entries);
  return {
    year: 2026,
    range: { from: new Date(2026, 0, 1), to: new Date(2026, 11, 5, 23, 59, 59, 999) },
    isYearToDate: true,
    totals: calculateTotals(entries),
    mix,
    rhythm: calculateRhythm(entries),
    firsts: calculateFirsts(entries, new Set()),
    topItems: rankItems(entries, 5),
    highlights: calculateTypeHighlights(entries),
    genres: [],
    comparison: calculateYearComparison(entries, previous, 2025),
    persona: choosePersona(buildPersonaInput(entries, new Set())),
    tastes: [],
    genreOfYear: null,
    subgenres: [],
  };
};

describe("wrapped view model", () => {
  it("uses the summary's year to select the headline fun fact", () => {
    const summary = summaryFor([createActivityEntry("g1", MediaType.GAME, { duration: 10080 })]);
    const factFor2025 = buildWrappedViewModel({ ...summary, year: 2025 }).big.funFact;

    expect(buildWrappedViewModel({ ...summary, year: 2025 }).big.funFact).toBe(factFor2025);
    expect(buildWrappedViewModel({ ...summary, year: 2021 }).big.funFact)
      .not.toBe(factFor2025);
  });

  it("shows whole-show rewatch totals and links in the TV block", () => {
    const summary = summaryFor([
      createActivityEntry("e1", MediaType.TV_EPISODE, { parentTitle: "Andor", parentId: "andor" }),
    ]);
    if (!summary.highlights.tv) {
      throw new Error("Expected TV highlights");
    }
    summary.highlights.tv.rewatches = [{ id: "andor", title: "Andor", count: 2 }];

    const tv = buildWrappedViewModel(summary).typeBlocks.find((block) => block.key === "tv");

    expect(tv?.stats).toContainEqual({ label: "Whole-show rewatches", value: "2" });
    expect(tv?.rewatches).toEqual([{ title: "Andor", count: 2, detailUrl: "/items/andor" }]);
  });

  it("fills exactly 100 waffle cells using largest remainders", () => {
    const cells = buildWaffleCells([
      { key: "tv", label: "TV", color: "", minutes: 1, sessions: 1 },
      { key: "game", label: "Games", color: "", minutes: 1, sessions: 1 },
      { key: "movie", label: "Movies", color: "", minutes: 1, sessions: 1 },
    ]);

    expect(cells).toHaveLength(100);
    expect(cells.filter((cell) => cell.label === "TV")).toHaveLength(34);
    expect(cells.filter((cell) => cell.label === "Games")).toHaveLength(33);
    expect(buildWaffleCells([])).toEqual([]);
  });

  it("gives each year a stable procedural theme", () => {
    const themes = [2022, 2023, 2024, 2025, 2026].map(buildWrappedTheme);

    expect(buildWrappedTheme(2026)).toEqual(themes[4]);
    expect(new Set(themes.map((theme) => JSON.stringify(theme))).size).toBe(themes.length);
    for (const theme of themes) {
      expect(theme.hero.fill).not.toBe(theme.highlight.fill);
    }
  });

  it("composes readable, non-overlapping shapes that stay clear of the copy for every year", () => {
    const gap = 0.3;
    for (let year = 2000; year <= 2100; year += 1) {
      const theme = buildWrappedTheme(year);
      expect(theme.hero.fill).not.toBe(buildWrappedTheme(year + 1).hero.fill);
      const clusters = [
        { cluster: theme.heroCluster, block: theme.hero },
        { cluster: theme.outroCluster, block: theme.outro },
      ];
      for (const { cluster, block } of clusters) {
        const { shapes } = cluster;
        expect(shapes).toHaveLength(4);
        for (const [index, shape] of shapes.entries()) {
          expect(shape.className).not.toMatch(/(bg|border|text)-black/);
          expect(shape.className.split(" ")).not.toContain(block.fill);
          expect(shape.className.split(" ")).not.toContain(block.border);
          expect(shape.className.split(" ")).not.toContain(block.text);
          expect(shape.bounds.left).toBeGreaterThanOrEqual(0);
          expect(shape.bounds.bottom).toBeLessThanOrEqual(SHAPE_FRAME.height);
          for (const other of shapes.slice(index + 1)) {
            const overlaps = shape.bounds.left - gap < other.bounds.right && other.bounds.left - gap < shape.bounds.right
              && shape.bounds.top - gap < other.bounds.bottom && other.bounds.top - gap < shape.bounds.bottom;
            expect(overlaps).toBe(false);
          }
        }
      }
    }
  });

  it("only builds type blocks for active types and trims month bars to the covered months", () => {
    const model = buildWrappedViewModel(
      summaryFor([
        createActivityEntry("g1", MediaType.GAME, { duration: 125, loggedAt: new Date(2026, 2, 1), platform: "PC" }),
        createActivityEntry("m1", MediaType.MOVIE, { duration: 100, loggedAt: new Date(2026, 4, 1), year: 1999 }),
      ]),
    );

    expect(model.typeBlocks.map((block) => block.key)).toEqual(["movie", "game"]);
    expect(model.rhythm.monthBars).toHaveLength(12);
    expect(model.rhythm.busiestMonth).toEqual({ label: "March", duration: "2h 5m" });
    expect(model.big).toMatchObject({ hours: 4, sessions: 2, duration: "3h 45m" });
  });

  it("adds a taste badge per type, skipping the type the title is about", () => {
    const summary = summaryFor([createActivityEntry("e1", MediaType.TV_EPISODE, { duration: 300, parentTitle: "Andor" })]);
    const tastes: WrappedSummary["tastes"] = [
      { key: "music", genre: "Pop", topItem: null },
      { key: "tv", genre: "Sci-Fi", topItem: null },
      { key: "movie", genre: "Horror", topItem: null },
      { key: "game", genre: null, topItem: { title: "Hades", plays: 9 } },
    ];
    const labels = (persona: Partial<WrappedSummary["persona"]>, overrides = tastes) =>
      buildWrappedViewModel({ ...summary, persona: { ...summary.persona, ...persona }, tastes: overrides })
        .tasteBadges.map((badge) => badge.label);

    expect(labels({ key: "binge-captain", seriesKey: "tv" })).toEqual([
      "with a soundtrack of Pop",
      "with a love of Horror films",
    ]);
    expect(labels({ key: "music-lover", seriesKey: "music" })).toEqual([
      "with a taste for Sci-Fi TV",
      "with a love of Horror films",
    ]);
    expect(labels({ key: "unstoppable", seriesKey: null }, [
      { key: "music", genre: null, topItem: { title: "Song", plays: 4 } },
      { key: "game", genre: "Roguelike", topItem: null },
    ])).toEqual(["with Song on repeat", "with a knack for Roguelike games"]);
  });

  it("describes the genre of the year across media types", () => {
    const summary = summaryFor([createActivityEntry("g1", MediaType.GAME, { duration: 300 })]);
    const model = buildWrappedViewModel({
      ...summary,
      genreOfYear: {
        name: "LGBTQ+",
        kind: "subgenre",
        minutes: 600,
        items: 6,
        byType: [{ key: "movie", items: 3 }, { key: "tv", items: 1 }, { key: "game", items: 2 }],
      },
    });

    expect(model.genreOfYear).toMatchObject({
      name: "LGBTQ+",
      headline: "A very queer year",
      icon: "rainbow",
      kindLabel: "Your top subgenre",
      duration: "10h",
      typesLabel: "films, TV and games",
      byType: [{ label: "3 films" }, { label: "1 show" }, { label: "2 games" }],
    });
  });

  it("labels like-for-like current-year comparisons", () => {
    const model = buildWrappedViewModel(
      summaryFor(
        [createActivityEntry("g1", MediaType.GAME, { duration: 300 })],
        [createActivityEntry("g0", MediaType.GAME, { duration: 200 })],
      ),
    );

    expect(model.comparison).toMatchObject({
      previousWindowLabel: "2025 (same dates)",
      isUp: true,
      percentLabel: "+50%",
      minutesDeltaLabel: "+1h 40m",
      biggestGrowth: { label: "Games" },
    });
  });
});
