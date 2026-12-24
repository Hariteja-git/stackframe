import { Injectable, Logger } from "@nestjs/common";
import type { ThrottlerStorage } from "@nestjs/throttler";
import { PrismaService } from "../prisma/prisma.service.js";

type ThrottlerStorageRecord = Awaited<ReturnType<ThrottlerStorage["increment"]>>;

/** Roughly one request in this many also deletes long-expired counters. */
const CLEANUP_EVERY = 200;

/**
 * Rate-limit counters stored in Postgres instead of process memory.
 *
 * On serverless hosting (Vercel) many short-lived copies of the API run at once,
 * so in-memory counters would each see only part of a user's traffic. A fixed
 * window per key, updated in one atomic statement, gives every copy the same count.
 */
@Injectable()
export class PostgresThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger("RateLimit");

  constructor(private readonly prisma: PrismaService) {}

  async increment(key: string, ttl: number, limit: number, _blockDuration: number, throttlerName: string): Promise<ThrottlerStorageRecord> {
    const id = `${throttlerName}:${key}`;
    // Starts a new window when the old one has ended; otherwise counts the hit in the current one.
    const [row] = await this.prisma.client.$queryRaw<{ hits: number; windowEndsAt: Date }[]>`
      INSERT INTO "RateLimit" ("key", "hits", "windowEndsAt")
      VALUES (${id}, 1, now() + ${ttl} * interval '1 millisecond')
      ON CONFLICT ("key") DO UPDATE SET
        "hits" = CASE WHEN "RateLimit"."windowEndsAt" <= now() THEN 1 ELSE "RateLimit"."hits" + 1 END,
        "windowEndsAt" = CASE WHEN "RateLimit"."windowEndsAt" <= now()
          THEN now() + ${ttl} * interval '1 millisecond' ELSE "RateLimit"."windowEndsAt" END
      RETURNING "hits", "windowEndsAt"`;

    if (Math.random() < 1 / CLEANUP_EVERY) void this.cleanup();

    const hits = Number(row!.hits);
    const secondsLeft = Math.max(1, Math.ceil((row!.windowEndsAt.getTime() - Date.now()) / 1000));
    const isBlocked = hits > limit;
    return { totalHits: hits, timeToExpire: secondsLeft, isBlocked, timeToBlockExpire: isBlocked ? secondsLeft : 0 };
  }

  private async cleanup(): Promise<void> {
    try {
      await this.prisma.client.$executeRaw`DELETE FROM "RateLimit" WHERE "windowEndsAt" < now() - interval '1 hour'`;
    } catch (error) {
      this.logger.warn(`Could not prune old rate-limit rows: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
