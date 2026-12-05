import { MediaType } from "@prisma/client";
import type { PrismaService } from "../../infrastructure/database/prisma.service";
import { TvRewatchService } from "./tv-rewatch.service";

describe("TvRewatchService", () => {
  const from = new Date(2025, 0, 1);
  const to = new Date(2025, 11, 31, 23, 59, 59, 999);
  let findMany: jest.Mock;
  let service: TvRewatchService;

  beforeEach(() => {
    findMany = jest.fn().mockResolvedValue([]);
    service = new TvRewatchService({
      mediaItem: { findMany },
    } as unknown as PrismaService);
  });

  it("loads the user's full eligible history through the period end, including unwatched catalog episodes", async () => {
    await service.findRewatches("user-2", { from, to });

    expect(findMany).toHaveBeenCalledWith({
      where: {
        createdByUserId: "user-2",
        type: MediaType.TV_SHOW,
        episodes: {
          some: {
            seasonNumber: { gt: 0 },
            logEntries: {
              some: {
                userId: "user-2",
                excludeFromStats: false,
                loggedAt: { gte: from, lte: to },
              },
            },
          },
        },
      },
      select: {
        id: true,
        title: true,
        episodes: {
          where: { seasonNumber: { gt: 0 } },
          select: {
            seasonNumber: true,
            logEntries: {
              where: {
                userId: "user-2",
                excludeFromStats: false,
                loggedAt: { lte: to },
              },
              select: { loggedAt: true },
            },
          },
        },
      },
    });
  });

  it("counts only completions in the period, inclusively, not partial or first viewings", async () => {
    const episode = (dates: Date[], seasonNumber = 1) => ({
      seasonNumber,
      logEntries: dates.map((loggedAt) => ({ loggedAt })),
    });
    findMany.mockResolvedValue([
      {
        id: "twice",
        title: "Twice",
        episodes: [episode([new Date(2024, 0, 1), from, to])],
      },
      {
        id: "old",
        title: "Old rewatch",
        episodes: [
          episode([
            new Date(2023, 0, 1),
            new Date(2024, 0, 1),
            new Date(2026, 0, 1),
          ]),
        ],
      },
      { id: "first", title: "First viewing", episodes: [episode([from])] },
      {
        id: "partial",
        title: "Partial",
        episodes: [
          episode([new Date(2024, 0, 1), from]),
          episode([new Date(2024, 0, 1)], 2),
        ],
      },
    ]);

    await expect(
      service.findRewatches("user-2", { from, to }),
    ).resolves.toEqual([{ id: "twice", title: "Twice", count: 2 }]);
    await expect(service.findRewatches("user-2", null)).resolves.toEqual([
      { id: "old", title: "Old rewatch", count: 2 },
      { id: "twice", title: "Twice", count: 2 },
    ]);
  });
});
