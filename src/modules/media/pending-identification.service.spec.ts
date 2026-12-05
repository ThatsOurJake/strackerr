import { Logger } from "@nestjs/common";
import { MediaType } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/database/prisma.service";
import type { MetadataService } from "../metadata/metadata.service";
import type { IdentificationService } from "./identification.service";
import { PendingIdentificationService } from "./pending-identification.service";

jest.mock("@paralleldrive/cuid2", () => ({
  createId: jest.fn(() => "mock-cuid-id"),
}));

const providerByType: Partial<Record<MediaType, string>> = {
  [MediaType.MUSIC_TRACK]: "musicbrainz",
};

const createService = (items: Array<{ id: string; title: string }>) => {
  const findMany = jest.fn(({ where }: { where: { type?: MediaType; AND?: Array<{ type?: MediaType }> } }) => {
    if ((where.type ?? where.AND?.[0]?.type) !== MediaType.MUSIC_TRACK) {
      return Promise.resolve([]);
    }
    return Promise.resolve(items.splice(0, 2));
  });
  const count = jest.fn(({ where }: { where: { type: MediaType } }) =>
    Promise.resolve(where.type === MediaType.MUSIC_TRACK ? 3 : 0),
  );
  const getProviderForUser = jest.fn((type: MediaType) => {
    const name = providerByType[type];
    return name ? Promise.resolve({ provider: { name } }) : Promise.reject(new Error("no provider"));
  });
  const identifyFromConfiguredAlias = jest.fn();

  const service = new PendingIdentificationService(
    { mediaItem: { findMany, count } } as unknown as PrismaService,
    { getProviderForUser } as unknown as MetadataService,
    { identifyFromConfiguredAlias } as unknown as IdentificationService,
  );
  return { service, findMany, count, identifyFromConfiguredAlias };
};

describe("PendingIdentificationService", () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, "log").mockImplementation();
    jest.spyOn(Logger.prototype, "warn").mockImplementation();
    jest.spyOn(Logger.prototype, "error").mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("identifies only skeletons carrying the user's configured provider alias and continues past failures", async () => {
    const { service, findMany, identifyFromConfiguredAlias } = createService([
      { id: "a", title: "One" },
      { id: "b", title: "Two" },
      { id: "c", title: "Three" },
    ]);
    identifyFromConfiguredAlias.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("404")).mockResolvedValueOnce({});

    await expect(service.run("user-1")).resolves.toEqual({
      state: "completed",
      total: 3,
      identified: 2,
      failed: 1,
    });

    expect(identifyFromConfiguredAlias.mock.calls).toEqual([
      ["a", "user-1"],
      ["b", "user-1"],
      ["c", "user-1"],
    ]);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          type: MediaType.MUSIC_TRACK,
          isSkeleton: true,
          externalAliases: { some: { userId: "user-1", providerNamespace: "musicbrainz" } },
        },
      }),
    );
    // A failed item must not be fetched again in the same run.
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { AND: [expect.objectContaining({ type: MediaType.MUSIC_TRACK }), { id: { gt: "b" } }] },
      }),
    );
  });

  it("stops after the current item when asked and allows one run per user", async () => {
    const { service, identifyFromConfiguredAlias } = createService([
      { id: "a", title: "One" },
      { id: "b", title: "Two" },
    ]);
    let release: () => void = () => undefined;
    identifyFromConfiguredAlias.mockImplementationOnce(
      () => new Promise<void>((resolve) => { release = resolve; }),
    );

    expect(service.start("user-1")).toBe(true);
    expect(service.start("user-1")).toBe(false);
    await new Promise((resolve) => setImmediate(resolve));
    expect(service.stop("user-1")).toBe(true);
    release();
    await new Promise((resolve) => setImmediate(resolve));

    expect(identifyFromConfiguredAlias).toHaveBeenCalledTimes(1);
    expect(service.getStatus("user-1")).toEqual(expect.objectContaining({ state: "stopped", identified: 1 }));
    expect(service.getStatus("user-2")).toEqual({ state: "idle" });
  });
});
