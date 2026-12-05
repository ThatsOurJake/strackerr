import { Injectable } from "@nestjs/common";
import { MediaType } from "@prisma/client";
import { PrismaService } from "../../infrastructure/database/prisma.service";
import { tvRewatchCompletionDates } from "../media/tv-rewatch.calculations";
import type { DateRange } from "./stats.service";

export interface TvShowRewatch {
  id: string;
  title: string;
  count: number;
}

@Injectable()
export class TvRewatchService {
  constructor(private readonly prisma: PrismaService) {}

  async findRewatches(
    userId: string,
    range: DateRange | null,
  ): Promise<TvShowRewatch[]> {
    const shows = await this.prisma.mediaItem.findMany({
      where: {
        createdByUserId: userId,
        type: MediaType.TV_SHOW,
        episodes: {
          some: {
            seasonNumber: { gt: 0 },
            logEntries: {
              some: {
                userId,
                excludeFromStats: false,
                loggedAt: range
                  ? { gte: range.from, lte: range.to }
                  : undefined,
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
                userId,
                excludeFromStats: false,
                loggedAt: range ? { lte: range.to } : undefined,
              },
              select: { loggedAt: true },
            },
          },
        },
      },
    });

    return shows
      .map((show) => ({
        id: show.id,
        title: show.title,
        count: tvRewatchCompletionDates(show.episodes).filter(
          (date) => !range || (date >= range.from && date <= range.to),
        ).length,
      }))
      .filter((show) => show.count > 0)
      .sort(
        (a, b) =>
          b.count - a.count ||
          a.title.localeCompare(b.title) ||
          a.id.localeCompare(b.id),
      );
  }
}
