import { execSync } from "node:child_process";
import path from "node:path";
import { config } from "dotenv";

/**
 * Applies migrations to the dedicated test database (non-destructive
 * `migrate deploy`). Each test file truncates its own tables, so the test
 * database must be separate from development data — enforced below.
 */
export default function setup() {
  config({ path: path.resolve(import.meta.dirname, "../../../.env"), quiet: true });
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is not set. See .env.example.");
  if (url === process.env.DATABASE_URL) {
    throw new Error("TEST_DATABASE_URL must differ from DATABASE_URL — integration tests truncate every table.");
  }
  const dbName = new URL(url).pathname.replace(/^\//, "");
  if (!dbName.endsWith("_test")) {
    throw new Error(`Refusing to run integration tests against "${dbName}": the test database name must end with "_test".`);
  }
  execSync("npx prisma migrate deploy", {
    cwd: path.resolve(import.meta.dirname, "../../../packages/database"),
    env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1" },
    stdio: "pipe",
  });
}
