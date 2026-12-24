import path from "node:path";
import { config as loadEnv } from "dotenv";
import { defineConfig } from "prisma/config";

// Load the monorepo root .env so a single file configures every package.
// Prisma commands run with this package as the working directory (npm -w).
loadEnv({ path: path.resolve(process.cwd(), "../../.env"), quiet: true });
loadEnv({ quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // `prisma generate` does not need a database, so a missing URL is only an error for migrate/studio.
    url: process.env.DATABASE_URL ?? "",
  },
});
