import { MediaType } from "@prisma/client";
import type { MetadataService } from "../metadata/metadata.service";
import type { EpisodeSyncService } from "./episode-sync.service";
import { IdentificationService } from "./identification.service";
import type { MediaService } from "./media.service";

jest.mock("@paralleldrive/cuid2", () => ({ createId: jest.fn() }));

describe("IdentificationService", () => {
  it("preserves the alias, links metadata, and starts TV sync without awaiting it", async () => {
    const update = jest.fn().mockResolvedValue({
      id: "show-1",
      type: MediaType.TV_SHOW,
      title: "Severance",
      isSkeleton: false,
    });
    const addExternalId = jest.fn();
    const addAlias = jest.fn();
    const syncShow = jest.fn().mockReturnValue(new Promise<void>(() => undefined));
    const events = { emit: jest.fn() };
    const provider = {
      name: "tmdb",
      getById: jest.fn().mockResolvedValue({
        externalId: "95396",
        title: "Severance",
        type: MediaType.TV_SHOW,
        description: "A workplace mystery",
        imageUrl: "https://image/poster.jpg",
        year: 2022,
        duration: 50,
      }),
    };
    const service = new IdentificationService(
      {
        hasUserAccess: jest.fn().mockResolvedValue(true),
        findByIdWithExternalIds: jest.fn().mockResolvedValue({
          id: "show-1",
          type: MediaType.TV_SHOW,
          title: "Severence",
          isSkeleton: true,
          createdByUserId: "user-1",
          externalIds: [],
        }),
        findById: jest.fn().mockResolvedValue({
          id: "show-1",
          type: MediaType.TV_SHOW,
          title: "Severence",
          isSkeleton: true,
          createdByUserId: "user-1",
        }),
        findByExternalId: jest.fn().mockResolvedValue(null),
        update,
        replaceProviderTagsForItem: jest.fn(),
        addExternalId,
        addAlias,
      } as unknown as MediaService,
      {
        getProviderForUser: jest.fn().mockResolvedValue({ provider, apiKey: "key" }),
      } as unknown as MetadataService,
      { syncShow } as unknown as EpisodeSyncService,
      events as never,
    );

    await expect(
      service.identify("show-1", "tmdb", "tv:95396", "user-1"),
    ).resolves.toEqual(expect.objectContaining({ title: "Severance" }));

    expect(update).toHaveBeenCalledWith("show-1", expect.objectContaining({
      title: "Severance",
      imageUrl: null,
      imageSourceUrl: "https://image/poster.jpg",
      isSkeleton: false,
    }));
    expect(addExternalId).toHaveBeenCalledWith("show-1", "user-1", "tmdb", "tv:95396");
    expect(addAlias).toHaveBeenCalledWith("show-1", "user-1", "Severence");
    expect(events.emit).toHaveBeenCalledWith("media.image.cache", {
      mediaItemId: "show-1",
      sourceUrl: "https://image/poster.jpg",
    });
    expect(syncShow).toHaveBeenCalledWith("show-1", "tmdb", "tv:95396", "key", "user-1");
  });

  it("does not retain or queue artwork when identifying a TV episode", async () => {
    const update = jest.fn().mockResolvedValue({
      id: "episode-1",
      type: MediaType.TV_EPISODE,
      title: "Pilot",
      isSkeleton: false,
    });
    const events = { emit: jest.fn() };
    const provider = {
      name: "tmdb",
      getById: jest.fn().mockResolvedValue({
        externalId: "tv:1:1:1",
        title: "Pilot",
        type: MediaType.TV_EPISODE,
        imageUrl: "https://image/episode.jpg",
      }),
    };
    const service = new IdentificationService(
      {
        hasUserAccess: jest.fn().mockResolvedValue(true),
        findByIdWithExternalIds: jest.fn().mockResolvedValue({
          id: "episode-1",
          type: MediaType.TV_EPISODE,
          title: "Episode 1",
          isSkeleton: true,
          createdByUserId: "user-1",
          externalIds: [],
        }),
        findById: jest.fn().mockResolvedValue({
          id: "episode-1",
          type: MediaType.TV_EPISODE,
          title: "Episode 1",
          isSkeleton: true,
          createdByUserId: "user-1",
        }),
        findByExternalId: jest.fn().mockResolvedValue(null),
        update,
        replaceProviderTagsForItem: jest.fn(),
        addExternalId: jest.fn(),
        addAlias: jest.fn(),
      } as unknown as MediaService,
      {
        getProviderForUser: jest.fn().mockResolvedValue({ provider }),
      } as unknown as MetadataService,
      { syncShow: jest.fn() } as unknown as EpisodeSyncService,
      events as never,
    );

    await service.identify("episode-1", "tmdb", "tv:1:1:1", "user-1");

    expect(update).toHaveBeenCalledWith(
      "episode-1",
      expect.objectContaining({ imageUrl: null, imageSourceUrl: null }),
    );
    expect(events.emit).not.toHaveBeenCalled();
  });

  it("rejects configured-alias identification when media is already identified", async () => {
    const service = new IdentificationService(
      {
        hasUserAccess: jest.fn().mockResolvedValue(true),
        findById: jest.fn().mockResolvedValue({
          id: "movie-1",
          type: MediaType.MOVIE,
          title: "Arrival",
          isSkeleton: false,
          createdByUserId: "user-1",
        }),
      } as unknown as MediaService,
      {} as MetadataService,
      {} as EpisodeSyncService,
    );

    await expect(
      service.identifyFromConfiguredAlias("movie-1", "user-1"),
    ).rejects.toThrow("already identified");
  });

  it("fails clearly when configured provider alias is missing", async () => {
    const service = new IdentificationService(
      {
        hasUserAccess: jest.fn().mockResolvedValue(true),
        findById: jest.fn().mockResolvedValue({
          id: "movie-1",
          type: MediaType.MOVIE,
          title: "Arrival",
          isSkeleton: true,
          createdByUserId: "user-1",
        }),
        listExternalAliases: jest.fn().mockResolvedValue([
          { providerNamespace: "steam", externalId: "app:620" },
        ]),
      } as unknown as MediaService,
      {
        getProviderForUser: jest.fn().mockResolvedValue({
          provider: { name: "tmdb" },
        }),
      } as unknown as MetadataService,
      {} as EpisodeSyncService,
    );

    await expect(
      service.identifyFromConfiguredAlias("movie-1", "user-1"),
    ).rejects.toThrow("missing external alias");
  });

  it("uses the configured provider alias to identify a skeleton item", async () => {
    const service = new IdentificationService(
      {
        hasUserAccess: jest.fn().mockResolvedValue(true),
        findById: jest.fn().mockResolvedValue({
          id: "movie-1",
          type: MediaType.MOVIE,
          title: "Arrival",
          isSkeleton: true,
          createdByUserId: "user-1",
        }),
        listExternalAliases: jest.fn().mockResolvedValue([
          { providerNamespace: "tmdb", externalId: "movie:329865" },
        ]),
      } as unknown as MediaService,
      {
        getProviderForUser: jest.fn().mockResolvedValue({
          provider: { name: "tmdb" },
          apiKey: "tmdb-key",
        }),
      } as unknown as MetadataService,
      {} as EpisodeSyncService,
    );

    const identifySpy = jest
      .spyOn(service, "identify")
      .mockResolvedValue({ id: "movie-1" } as never);

    await service.identifyFromConfiguredAlias("movie-1", "user-1");

    expect(identifySpy).toHaveBeenCalledWith(
      "movie-1",
      "tmdb",
      "movie:329865",
      "user-1",
      undefined,
    );
  });
  it("refetches only provider tags when tags is the only selected field", async () => {
    const update = jest.fn().mockResolvedValue({ id: "track-1", type: MediaType.MUSIC_TRACK });
    const replaceProviderTagsForItem = jest.fn();
    const createService = () =>
      new IdentificationService(
        {
          hasUserAccess: jest.fn().mockResolvedValue(true),
          findByIdWithExternalIds: jest.fn().mockResolvedValue({
            id: "track-1",
            type: MediaType.MUSIC_TRACK,
            title: "Teardrop",
            isSkeleton: false,
            externalIds: [{ provider: "musicbrainz", externalId: "musicbrainz:abc" }],
          }),
          update,
          replaceProviderTagsForItem,
        } as unknown as MediaService,
        {
          getProviderForUser: jest.fn().mockResolvedValue({
            provider: {
              name: "musicbrainz",
              getById: jest.fn().mockResolvedValue({
                externalId: "musicbrainz:abc",
                title: "Renamed",
                type: MediaType.MUSIC_TRACK,
                tags: ["Trip-Hop"],
                genres: ["Trip-Hop"],
              }),
            },
          }),
        } as unknown as MetadataService,
        {} as EpisodeSyncService,
      );

    await createService().refetch("track-1", "user-1", ["tags"]);
    expect(update).toHaveBeenCalledWith("track-1", { isSkeleton: false });
    expect(replaceProviderTagsForItem).toHaveBeenCalledWith("track-1", "user-1", "musicbrainz", ["Trip-Hop"], ["Trip-Hop"]);

    replaceProviderTagsForItem.mockClear();
    await createService().refetch("track-1", "user-1", ["title"]);
    expect(replaceProviderTagsForItem).not.toHaveBeenCalled();
  });
});
