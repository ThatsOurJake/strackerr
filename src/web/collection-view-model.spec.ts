import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MediaType } from "@prisma/client";
import hbs from "hbs";
import type { MediaDetail } from "../modules/collection/collection.service";
import { createActivityEntry } from "../test-utils/activity-entry.factory";
import {
  toCollectionViewModel,
  toItemEditViewModel,
  toItemMergeViewModel,
  toMediaDetailViewModel,
} from "./collection-view-model";

describe("collection view models", () => {
  it("preserves additive filters in type, letter, and pagination URLs", () => {
    const model = toCollectionViewModel({
      items: [],
      availableLetters: new Set(["O"]),
      page: 2,
      totalPages: 3,
      totalItems: 100,
    }, {
      type: MediaType.TV_SHOW,
      unidentified: true,
      letter: "O",
      page: 2,
    });

    expect(model.typeFilters.find((filter) => filter.slug === "game")?.url)
      .toBe("/collection?type=game&filter=unidentified&letter=O");
    expect(model.letters.find((letter) => letter.label === "O")).toMatchObject({
      active: true,
      enabled: true,
    });
    expect(model.next?.url)
      .toBe("/collection?type=tv&filter=unidentified&letter=O&page=3");
  });

  it("counts unique watched episodes and totals only the current user's episode logs", () => {
    const detail = {
      id: "show-1",
      type: MediaType.TV_SHOW,
      title: "The Show",
      description: "Description",
      imageUrl: null,
      mediaTags: [],
      logEntries: [],
      episodes: [
        {
          id: "episode-1",
          seasonNumber: 1,
          episodeNumber: 1,
          title: "Pilot",
          logEntries: [
            createActivityEntry("watch-1", MediaType.TV_EPISODE, { duration: 45 }),
            createActivityEntry("watch-2", MediaType.TV_EPISODE, { duration: 40 }),
          ],
        },
        {
          id: "episode-2",
          seasonNumber: 1,
          episodeNumber: 2,
          title: "Second",
          logEntries: [],
        },
      ],
    } as unknown as MediaDetail;

    const model = toMediaDetailViewModel(detail);

    expect(model.episodesWatched).toBe(1);
    expect(model.rewatchCount).toBe(0);
    expect(model.episodeDuration).toBe("1h 25m");
    expect(model.seasons[0].episodes).toEqual([
      expect.objectContaining({ id: "episode-1", watchCount: 2, totalDuration: "1h 25m", watched: true }),
      expect.objectContaining({ id: "episode-2", watchCount: 0, totalDuration: "0m", watched: false }),
    ]);
  });

  it("shows the latest episode watch and splits newest-first history without mutating the logs", () => {
    const episode = createActivityEntry("episode", MediaType.TV_EPISODE, {
      seasonNumber: 1,
      episodeNumber: 1,
    });
    const logs = [2, 5, 1, 4, 3].map((day) => ({
      ...createActivityEntry(`watch-${day}`, MediaType.TV_EPISODE, {
        loggedAt: new Date(`2026-12-0${day}T12:00:00Z`),
        duration: day === 4 ? null : day === 3 ? 0 : 45,
      }),
      description: "Episode watch note",
    }));
    const detail: MediaDetail = {
      ...episode.mediaItem,
      type: MediaType.TV_SHOW,
      externalIds: [],
      externalAliases: [],
      mediaTags: [],
      logEntries: [],
      episodes: [{ ...episode.mediaItem, logEntries: logs }],
    };

    const model = toMediaDetailViewModel(detail).seasons[0].episodes[0];

    expect(model.latestWatch).toEqual({
      id: "watch-5",
      date: "5 Dec 2026",
      dateTime: "2026-12-05T12:00:00.000Z",
      durationLabel: "45m",
    });
    expect(model.recentWatches).toEqual([
      model.latestWatch,
      { id: "watch-4", date: "4 Dec 2026", dateTime: "2026-12-04T12:00:00.000Z", durationLabel: null },
      { id: "watch-3", date: "3 Dec 2026", dateTime: "2026-12-03T12:00:00.000Z", durationLabel: "0m" },
    ]);
    expect(model.olderWatches.map((watch) => watch.id)).toEqual(["watch-2", "watch-1"]);
    expect(logs.map((log) => log.id)).toEqual(["watch-2", "watch-5", "watch-1", "watch-4", "watch-3"]);
  });

  it.each([0, 1, 3, 4])("handles the history disclosure boundary with %i episode watches", (count) => {
    const episode = createActivityEntry("episode", MediaType.TV_EPISODE);
    const detail: MediaDetail = {
      ...episode.mediaItem,
      type: MediaType.TV_SHOW,
      externalIds: [],
      externalAliases: [],
      mediaTags: [],
      logEntries: [],
      episodes: [{
        ...episode.mediaItem,
        logEntries: Array.from({ length: count }, (_, index) =>
          createActivityEntry(`watch-${index}`, MediaType.TV_EPISODE),
        ),
      }],
    };

    const model = toMediaDetailViewModel(detail).seasons[0].episodes[0];

    expect(model.watched).toBe(count > 0);
    expect(model.latestWatch).toEqual(count > 0 ? model.recentWatches[0] : null);
    expect(model.watchCountLabel).toBe(count === 1 ? "1 watch" : `${count} watches`);
    expect(model.recentWatches).toHaveLength(Math.min(count, 3));
    expect(model.olderWatches).toHaveLength(Math.max(count - 3, 0));
  });

  it("renders episode history disclosures without watch notes or empty history controls", () => {
    const episode = createActivityEntry("episode", MediaType.TV_EPISODE, {
      seasonNumber: 1,
      episodeNumber: 1,
      title: "Pilot",
    });
    const detail: MediaDetail = {
      ...episode.mediaItem,
      type: MediaType.TV_SHOW,
      externalIds: [],
      externalAliases: [],
      mediaTags: [],
      logEntries: [],
      episodes: [
        {
          ...episode.mediaItem,
          logEntries: [1, 2, 3, 4].map((day) => ({
            ...createActivityEntry(`watch-${day}`, MediaType.TV_EPISODE, {
              loggedAt: new Date(`2026-12-0${day}T12:00:00Z`),
            }),
            description: "Hidden watch note",
          })),
        },
        { ...episode.mediaItem, id: "unwatched", episodeNumber: 2, title: "Second", logEntries: [] },
      ],
    };
    const handlebars = hbs.create().handlebars;
    handlebars.registerPartial("collection_detail_header", "");
    const render = handlebars.compile(
      readFileSync(join(__dirname, "../../views/pages/collection/tv-show.hbs"), "utf8"),
    );

    const html = render(toMediaDetailViewModel(detail));

    expect(html).toContain('aria-label="Watch history for season 1, episode 1: Pilot. 4 watches. Last watched 4 Dec 2026."');
    expect(html).toContain('<time datetime="2026-12-04T12:00:00.000Z">4 Dec 2026</time>');
    expect(html).toContain("Older watches (1)");
    expect(html).toContain("No duration");
    expect(html.match(/class="group\/episode /g)).toHaveLength(1);
    expect(html).toContain("0 watches");
    expect(html).not.toContain("Hidden watch note");
  });

  it("exposes a whole-show count rather than a count for each season", () => {
    const episode = createActivityEntry("episode", MediaType.TV_EPISODE);
    const detail = {
      ...episode.mediaItem,
      type: MediaType.TV_SHOW,
      externalIds: [],
      externalAliases: [],
      mediaTags: [],
      logEntries: [],
      episodes: [1, 2].flatMap((seasonNumber) =>
        [1, 2, 3, 4].map((episodeNumber) => ({
          ...episode.mediaItem,
          seasonNumber,
          episodeNumber,
          logEntries: episodeNumber <= 3 ? [episode, episode, episode] : [],
        })),
      ),
    };

    expect(toMediaDetailViewModel(detail).rewatchCount).toBe(2);
    detail.episodes[4].logEntries = [];
    expect(toMediaDetailViewModel(detail).rewatchCount).toBe(0);
  });

  it("exposes identify for skeletons and refetch for identified items", () => {
    const skeleton = {
      id: "movie-1",
      type: MediaType.MOVIE,
      title: "Unknown movie",
      isSkeleton: true,
      description: null,
      imageUrl: null,
      externalIds: [],
      mediaTags: [],
      logEntries: [],
      episodes: [],
    } as unknown as MediaDetail;
    const identified = {
      ...skeleton,
      isSkeleton: false,
      externalIds: [{ provider: "tmdb", externalId: "movie:1" }],
    } as unknown as MediaDetail;

    expect(toMediaDetailViewModel(skeleton).identifyUrl)
      .toBe("/collection/movie/movie-1/identify");
    expect(toMediaDetailViewModel(identified).identifyUrl).toBeNull();
    expect(toMediaDetailViewModel(identified).refetchUrl).toBe("/collection/movie/movie-1/identify/refetch");
  });

  it("shows item genres on the detail page and groups tags with their genre mapping on the edit page", () => {
    const detail = {
      id: "show-1",
      type: MediaType.TV_SHOW,
      title: "Heartstopper",
      isSkeleton: false,
      description: null,
      imageUrl: null,
      mainGenre: null,
      externalIds: [],
      mediaTags: [
        { tagId: "t1", source: "PROVIDER", providerNamespace: "tmdb", isGenre: true, genreRank: 0, tag: { displayName: "Drama" } },
        { tagId: "t2", source: "PROVIDER", providerNamespace: "tmdb", isGenre: false, genreRank: null, tag: { displayName: "lgbt" } },
        { tagId: "t3", source: "PROVIDER", providerNamespace: "tmdb", isGenre: false, genreRank: null, tag: { displayName: "sitcom" } },
        { tagId: "t4", source: "MANUAL", providerNamespace: "", isGenre: false, genreRank: null, tag: { displayName: "comfort" } },
      ],
      logEntries: [],
      episodes: [],
      externalAliases: [],
    } as unknown as MediaDetail;

    expect(toMediaDetailViewModel(detail).genres.map((genre) => [genre.name, genre.isMain]))
      .toEqual([["Drama", true], ["LGBTQ+", false]]);

    const edit = toItemEditViewModel(detail, { mainGenre: "LGBTQ+" });
    expect(edit).toMatchObject({ providerMainGenre: "Drama", userPickedMainGenre: true });
    expect(edit.genres.map((genre) => genre.name)).toEqual(["LGBTQ+", "Drama"]);
    expect(edit.tagGroups.map((group) => [group.title, group.rows.map((row) => [row.label, row.mapsTo])])).toEqual([
      ["Provider genres", [["Drama", "Drama"]]],
      ["Provider keywords", [["lgbt", "LGBTQ+"], ["sitcom", null]]],
      ["Manual tags", [["comfort", null]]],
    ]);
  });

  it("uses the latest session description as music header artist fallback", () => {
    const detail = {
      id: "track-1",
      type: MediaType.MUSIC_TRACK,
      title: "The Chain",
      description: null,
      isSkeleton: true,
      imageUrl: null,
      externalIds: [],
      mediaTags: [],
      logEntries: [
        {
          id: "log-2",
          loggedAt: new Date("2026-09-03T00:00:00Z"),
          duration: 4,
          description: "Fleetwood Mac",
        },
        {
          id: "log-1",
          loggedAt: new Date("2026-09-01T00:00:00Z"),
          duration: 4,
          description: "",
        },
      ],
      episodes: [],
    } as unknown as MediaDetail;

    const model = toMediaDetailViewModel(detail);

    expect(model.artist).toBe("Fleetwood Mac");
    expect(model.description).toBeNull();
  });

  it("builds edit view rows for history and aliases with selected removals", () => {
    const detail = {
      id: "show-1",
      type: MediaType.TV_SHOW,
      title: "The Show",
      description: "Description",
      imageUrl: null,
      externalAliases: [
        {
          id: "alias-1",
          mediaItemId: "show-1",
          providerNamespace: "tmdb",
          externalId: "123",
          createdAt: new Date("2026-09-01T00:00:00Z"),
        },
      ],
      mediaTags: [],
      logEntries: [
        {
          id: "log-1",
          loggedAt: new Date("2026-09-02T00:00:00Z"),
          duration: 50,
        },
      ],
      episodes: [
        {
          id: "episode-1",
          seasonNumber: 1,
          episodeNumber: 1,
          title: "Pilot",
          logEntries: [{ id: "log-2", loggedAt: new Date("2026-09-03T00:00:00Z"), duration: 40 }],
        },
      ],
    } as unknown as MediaDetail;

    const model = toItemEditViewModel(detail, {
      title: "Edited Show",
      description: "Updated",
      removeLogEntryIds: ["log-2"],
      aliases: [
        {
          rowKey: "alias-1",
          id: "alias-1",
          providerNamespace: "tmdb",
          externalId: "123",
          remove: true,
        },
      ],
    });

    expect(model.titleValue).toBe("Edited Show");
    expect(model.historyRows.length).toBe(2);
    expect(model.historyRows[0]).toMatchObject({ id: "log-2", selected: true });
    expect(model.selectedHistoryCount).toBe(1);
    expect(model.selectedAliasRemovalCount).toBe(1);
  });

  it("defaults merge metadata to the selected survivor and preserves source selections", () => {
    const source = {
      id: "source-1",
      type: MediaType.MOVIE,
      title: "Moonquest [yogscast]",
      isSkeleton: true,
      description: "Source description",
      year: 2014,
      duration: 50,
      imageUrl: null,
      imageSourceUrl: "https://example.test/source.jpg",
      logEntries: [{ id: "log-1" }],
      episodes: [],
    } as unknown as MediaDetail;
    const target = {
      ...source,
      id: "target-1",
      title: "Moonquest",
      isSkeleton: false,
      logEntries: [],
    } as unknown as MediaDetail;

    const model = toItemMergeViewModel(source, [{ id: target.id, title: target.title, year: 2014 }], {
      target,
      sourceFields: ["title", "artwork"],
    });

    expect(model.mergeUrl).toBe("/items/source-1/merge");
    expect(model.fieldRows.find((field) => field.key === "title")).toMatchObject({
      sourceSelected: true,
      targetSelected: false,
    });
    expect(model.fieldRows.find((field) => field.key === "description")).toMatchObject({
      sourceSelected: false,
      targetSelected: true,
    });
  });

  it("counts TV episode activity in the merge preview", () => {
    const source = {
      id: "source-show",
      type: MediaType.TV_SHOW,
      title: "Source show",
      logEntries: [],
      episodes: [
        { logEntries: [{ id: "log-1" }] },
        { logEntries: [{ id: "log-2" }] },
      ],
    } as unknown as MediaDetail;

    const model = toItemMergeViewModel(source, []);

    expect(model.sourceLogCount).toBe(2);
  });
});
