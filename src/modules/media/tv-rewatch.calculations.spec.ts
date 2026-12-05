import {
  countTvRewatches,
  tvRewatchCompletionDates,
} from "./tv-rewatch.calculations";

const season = (seasonNumber: number | null, counts: number[]) =>
  counts.map((count) => ({
    seasonNumber,
    logEntries: Array.from({ length: count }, (_, index) => ({
      loggedAt: new Date(2024 + index, 0, 1),
    })),
  }));

describe("whole-show TV rewatches", () => {
  it("accepts exactly 75% per season and excludes the first viewing", () => {
    expect(countTvRewatches(season(1, [3, 3, 3, 0]))).toBe(2);
    expect(countTvRewatches(season(1, [1, 1, 1, 0]))).toBe(0);
    expect(countTvRewatches(season(1, [3, 3, 0, 0]))).toBe(0);
  });

  it("rounds up the required number of episodes and cannot inflate counts from a few favourites", () => {
    expect(countTvRewatches(season(1, [2, 2, 2, 0, 0]))).toBe(0);
    expect(countTvRewatches(season(1, [2, 2, 2, 2, 0]))).toBe(1);
    expect(countTvRewatches(season(1, [100, 1, 1, 1]))).toBe(0);
  });

  it("requires every season, not just four of six, and uses the least-watched qualifying season", () => {
    const firstFour = [1, 2, 3, 4].flatMap((number) =>
      season(number, [3, 3, 3, 0]),
    );
    expect(
      countTvRewatches([
        ...firstFour,
        ...season(5, [1, 1, 1, 0]),
        ...season(6, [1, 1, 1, 0]),
      ]),
    ).toBe(0);
    expect(
      countTvRewatches([
        ...season(1, [3, 3, 3, 0]),
        ...season(2, [2, 2, 2, 0]),
      ]),
    ).toBe(1);
    expect(
      countTvRewatches([
        ...firstFour,
        ...season(5, [3, 3, 3, 0]),
        ...season(6, [0, 0, 0, 0]),
      ]),
    ).toBe(0);
  });

  it("ignores specials and unknown seasons, and handles empty catalogs", () => {
    expect(
      countTvRewatches([
        ...season(1, [2, 2, 2, 0]),
        ...season(0, [0]),
        ...season(null, [0]),
      ]),
    ).toBe(1);
    expect(countTvRewatches([])).toBe(0);
    expect(countTvRewatches(season(0, [3]))).toBe(0);
  });

  it("dates each rewatch when the last season qualifies, ignoring late or missing minority episodes", () => {
    const episodes = [...season(1, [3, 3, 3, 0]), ...season(2, [3, 3, 3, 1])];
    episodes[6].logEntries = [
      { loggedAt: new Date(2026, 7, 1) },
      { loggedAt: new Date(2025, 5, 1) },
      { loggedAt: new Date(2024, 0, 1) },
    ];
    const original = episodes[6].logEntries.map((entry) => entry.loggedAt);

    expect(tvRewatchCompletionDates(episodes)).toEqual([
      new Date(2025, 5, 1),
      new Date(2026, 7, 1),
    ]);
    expect(episodes[6].logEntries.map((entry) => entry.loggedAt)).toEqual(
      original,
    );
  });
});
