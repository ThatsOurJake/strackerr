import {
  canonicalGenres,
  genreIcon,
  genresForProviderTag,
  pickDisplayGenres,
  promotedKeywordGenre,
  resolveItemGenres,
} from "./genre-vocabulary";

describe("canonicalGenres", () => {
  it.each([
    ["Sci-Fi & Fantasy", "tv", ["Sci-Fi", "Fantasy"]],
    ["Science Fiction", "movie", ["Sci-Fi"]],
    ["Science fiction", "game", ["Sci-Fi"]],
    ["Space Exploration", "boardgame", ["Sci-Fi"]],
    ["Action & Adventure", "tv", ["Action", "Adventure"]],
    ["Role-playing (RPG)", "game", ["RPG"]],
    ["Wargame", "boardgame", ["Strategy"]],
    ["fantasy", "movie", ["Fantasy"]],
    ["slice of life", "tv", ["Slice of Life"]],
    ["post-apocalyptic", "game", ["Post-Apocalyptic"]],
    ["TV Movie", "movie", []],
    ["Expansion for Base-game", "boardgame", []],
  ] as const)("maps %s (%s) onto the shared vocabulary", (raw, series, expected) => {
    expect(canonicalGenres(raw, series)).toEqual(expected);
  });

  it.each([
    ["dance-pop", "Pop"],
    ["synth-pop", "Pop"],
    ["pop punk", "Punk"],
    ["trip-hop", "Electronic"],
    ["indie rock", "Rock"],
    ["neo-soul", "R&B & Soul"],
    ["death metal", "Metal"],
    ["k-pop", "K-Pop"],
    ["vaporwave", "Vaporwave"],
  ])("groups the music genre %s into %s", (raw, expected) => {
    expect(canonicalGenres(raw, "music")).toEqual([expected]);
  });

  it.each([
    ["boys' love (bl)", "Boys' Love"],
    ["Boys' Love", "Boys' Love"],
    ["yaoi", "Boys' Love"],
    ["girls' love (gl)", "Girls' Love"],
    ["yuri", "Girls' Love"],
    ["lgbt", "LGBTQ+"],
    ["lgbtq+", "LGBTQ+"],
    ["lgbt teen", "LGBTQ+"],
    ["gay romance", "LGBTQ+"],
    ["male homosexuality", "LGBTQ+"],
    ["sapphic", "LGBTQ+"],
    ["non-binary", "LGBTQ+"],
    ["coming out", "LGBTQ+"],
    ["drag queen competition", "LGBTQ+"],
    ["drag", "LGBTQ+"],
  ])("promotes the keyword %s to %s", (raw, expected) => {
    expect(promotedKeywordGenre(raw)).toBe(expected);
  });

  it.each(["dragon", "dragon riding", "dungeons and dragons", "pretending to be gay", "based on novel or book", "blood"])(
    "does not promote the keyword %s",
    (raw) => {
      expect(promotedKeywordGenre(raw)).toBeNull();
    },
  );

  it("only counts keywords that are promoted, and maps official genres", () => {
    expect(genresForProviderTag("Sci-Fi & Fantasy", true, "tv")).toEqual(["Sci-Fi", "Fantasy"]);
    expect(genresForProviderTag("boys' love (bl)", false, "tv")).toEqual(["Boys' Love"]);
    expect(genresForProviderTag("sitcom", false, "tv")).toEqual([]);
  });

  describe("resolveItemGenres", () => {
    const link = (label: string, genreRank: number | null, source = "PROVIDER") =>
      ({ label, isGenre: genreRank !== null, genreRank, source });
    const links = [
      link("Mystery", 1),
      link("Sci-Fi & Fantasy", 0),
      link("lgbt", null),
      link("sitcom", null),
      link("Horror", null, "MANUAL"),
    ];

    it("uses the provider's first genre as main and everything else as subgenres", () => {
      expect(resolveItemGenres(links, "tv", null)).toMatchObject({
        main: "Sci-Fi",
        mainSource: "provider",
        providerMain: "Sci-Fi",
        subgenres: ["Fantasy", "LGBTQ+", "Mystery"],
      });
    });

    it("lets the user's pick override the provider, ignoring picks that are no longer genres", () => {
      expect(resolveItemGenres(links, "tv", "LGBTQ+")).toMatchObject({
        main: "LGBTQ+",
        mainSource: "user",
        subgenres: ["Fantasy", "Mystery", "Sci-Fi"],
      });
      expect(resolveItemGenres(links, "tv", "Horror")).toMatchObject({ main: "Sci-Fi", mainSource: "provider" });
    });

    it("skips dropped provider genres when finding the provider's main", () => {
      expect(resolveItemGenres([link("TV Movie", 0), link("Drama", 1)], "movie", null).main).toBe("Drama");
      expect(resolveItemGenres([link("lgbt", null)], "tv", null)).toMatchObject({ main: null, subgenres: ["LGBTQ+"] });
    });
  });

  it("shows the main genre plus up to four seeded subgenres that stay the same for an item", () => {
    const genres = resolveItemGenres(
      ["Drama", "Comedy", "Crime", "Mystery", "Romance", "Thriller", "Western"].map((label, rank) =>
        ({ label, isGenre: true, genreRank: rank, source: "PROVIDER" })),
      "movie",
      null,
    );

    const shown = pickDisplayGenres(genres, "item-1");

    expect(shown).toHaveLength(5);
    expect(shown[0]).toMatchObject({ name: "Drama", isMain: true });
    expect(pickDisplayGenres(genres, "item-1")).toEqual(shown);
    expect(new Set(["item-2", "item-3", "item-4", "item-5"].map((seed) =>
      pickDisplayGenres(genres, seed).map((genre) => genre.name).join()))).not.toEqual(new Set([shown.map((genre) => genre.name).join()]));
  });

  it("maps genres to icons, falling back to a tag", () => {
    expect(genreIcon("LGBTQ+")).toBe("rainbow");
    expect(genreIcon("Drama")).toBe("drama");
    expect(genreIcon("Vaporwave")).toBe("tag");
    expect(resolveItemGenres([{ label: "Horror", isGenre: true, genreRank: 0, source: "PROVIDER" }], "movie", null).all[0].icon)
      .toBe("skull");
  });
});
