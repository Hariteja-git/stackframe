import { Inject, Injectable, type OnModuleDestroy } from "@nestjs/common";
import { createPrismaClient, type PrismaClient } from "@stackframe/database";
import { ENV, type Env } from "../config/env.js";

/** Thin wrapper exposing a single Prisma client to the Nest container. */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly client: PrismaClient;

  constructor(@Inject(ENV) env: Env) {
    // On Vercel many instances run at once, each with its own pool, so each keeps only a few
    // connections and lets idle ones go quickly to stay within the database's connection limit.
    this.client = createPrismaClient(env.DATABASE_URL, process.env.VERCEL ? { max: 3, idleTimeoutMillis: 5_000 } : {});
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }
}
