import { PrismaPg } from "@prisma/adapter-pg";
import type { PoolConfig } from "pg";
import { PrismaClient } from "./generated/prisma/client.js";

export * from "./generated/prisma/client.js";

/**
 * Creates a Prisma client using the node-postgres driver adapter. Works with
 * Prisma Postgres (direct TCP connection string) and any PostgreSQL server.
 */
export function createPrismaClient(
  connectionString: string = process.env.DATABASE_URL ?? "",
  pool: Pick<PoolConfig, "max" | "idleTimeoutMillis"> = {},
): PrismaClient {
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env and paste your Prisma Postgres connection string (see docs/DEVELOPMENT.md).",
    );
  }
  const adapter = new PrismaPg({ connectionString, ...pool });
  return new PrismaClient({ adapter });
}
