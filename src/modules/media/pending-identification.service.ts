import { Injectable, Logger } from "@nestjs/common";
import { MediaType, Prisma } from "@prisma/client";
import { PrismaService } from "../../infrastructure/database/prisma.service";
import { MetadataService } from "../metadata/metadata.service";
import { IdentificationService } from "./identification.service";

const BATCH_SIZE = 100;
const IDENTIFIABLE_TYPES = Object.values(MediaType).filter(
  (type) => type !== MediaType.TV_EPISODE,
);

export interface PendingIdentificationStatus {
  state: "idle" | "running" | "stopping" | "completed" | "stopped" | "failed";
  total?: number;
  identified?: number;
  failed?: number;
}

/**
 * Identifies a user's unidentified items in the background using provider ids already stored as
 * external aliases (e.g. MusicBrainz recording ids attached by importers). Provider rate limits
 * still apply, so large libraries take a while; re-running resumes because identified items drop out.
 */
@Injectable()
export class PendingIdentificationService {
  private readonly logger = new Logger(PendingIdentificationService.name);
  private readonly statuses = new Map<string, PendingIdentificationStatus>();
  private readonly stopRequested = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly metadataService: MetadataService,
    private readonly identificationService: IdentificationService,
  ) { }

  getStatus(userId: string): PendingIdentificationStatus {
    return { ...(this.statuses.get(userId) ?? { state: "idle" }) };
  }

  isRunning(userId: string) {
    const state = this.statuses.get(userId)?.state;
    return state === "running" || state === "stopping";
  }

  async countPending(userId: string): Promise<number> {
    let total = 0;
    for (const where of await this.pendingFilters(userId)) {
      total += await this.prisma.mediaItem.count({ where });
    }
    return total;
  }

  start(userId: string): boolean {
    if (this.isRunning(userId)) {
      return false;
    }
    this.stopRequested.delete(userId);
    this.statuses.set(userId, { state: "running", identified: 0, failed: 0 });
    void this.run(userId);
    return true;
  }

  stop(userId: string): boolean {
    const status = this.statuses.get(userId);
    if (status?.state !== "running") {
      return false;
    }
    this.stopRequested.add(userId);
    status.state = "stopping";
    return true;
  }

  async run(userId: string): Promise<PendingIdentificationStatus> {
    const status = this.statuses.get(userId) ?? { state: "running" as const, identified: 0, failed: 0 };
    this.statuses.set(userId, status);
    this.logger.log(`Pending identification started for user ${userId}.`);

    try {
      const filters = await this.pendingFilters(userId);
      status.total = 0;
      for (const where of filters) {
        status.total += await this.prisma.mediaItem.count({ where });
      }

      for (const where of filters) {
        // Cursor by id so items that fail to identify aren't retried within the same run.
        let lastId: string | undefined;
        while (!this.stopRequested.has(userId)) {
          const batch = await this.prisma.mediaItem.findMany({
            where: lastId ? { AND: [where, { id: { gt: lastId } }] } : where,
            select: { id: true, title: true },
            orderBy: { id: "asc" },
            take: BATCH_SIZE,
          });
          if (batch.length === 0) {
            break;
          }
          for (const item of batch) {
            if (this.stopRequested.has(userId)) {
              break;
            }
            lastId = item.id;
            try {
              await this.identificationService.identifyFromConfiguredAlias(item.id, userId);
              status.identified = (status.identified ?? 0) + 1;
            } catch (error: unknown) {
              status.failed = (status.failed ?? 0) + 1;
              const message = error instanceof Error ? error.message : String(error);
              this.logger.warn(`Could not identify "${item.title}" (${item.id}): ${message}`);
            }
          }
        }
      }

      status.state = this.stopRequested.has(userId) ? "stopped" : "completed";
      this.logger.log(
        `Pending identification ${status.state} for user ${userId}: identified ${status.identified}, failed ${status.failed}.`,
      );
    } catch (error: unknown) {
      status.state = "failed";
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Pending identification failed for user ${userId}: ${message}`);
    } finally {
      this.stopRequested.delete(userId);
    }
    return { ...status };
  }

  /** One filter per media type: unidentified items carrying an alias for the user's configured provider. */
  private async pendingFilters(userId: string): Promise<Prisma.MediaItemWhereInput[]> {
    const filters: Prisma.MediaItemWhereInput[] = [];
    for (const type of IDENTIFIABLE_TYPES) {
      let providerName: string;
      try {
        providerName = (await this.metadataService.getProviderForUser(type, userId)).provider.name;
      } catch {
        continue;
      }
      filters.push({
        type,
        isSkeleton: true,
        externalAliases: { some: { userId, providerNamespace: providerName } },
      });
    }
    return filters;
  }
}
