// Builds one app of the monorepo on Vercel: `node scripts/vercel-build.mjs api|web`.
// Each Vercel project points its Root Directory at its app and runs this from there.
import { execSync } from "node:child_process";
import path from "node:path";

const target = process.argv[2];
if (target !== "api" && target !== "web") {
  console.error("Usage: node scripts/vercel-build.mjs api|web");
  process.exit(1);
}

const root = path.resolve(import.meta.dirname, "..");
const run = (command) => {
  console.log(`\n> ${command}`);
  execSync(command, { cwd: root, stdio: "inherit" });
};

run("npm run build -w @stackframe/shared");

if (target === "api") {
  run("npm run generate -w @stackframe/database");
  run("npm run build -w @stackframe/database");
  // Only production deploys change the database; preview builds of a branch must not
  // apply its unmerged migrations to the shared database.
  if (process.env.VERCEL_ENV === "production") {
    if (!process.env.DATABASE_URL) {
      console.error("DATABASE_URL is not set for the Production environment in this Vercel project.");
      process.exit(1);
    }
    run("npm run migrate:deploy -w @stackframe/database");
  } else {
    console.log(`\nSkipping database migrations (VERCEL_ENV=${process.env.VERCEL_ENV ?? "unset"}).`);
  }
  run("npm run build -w @stackframe/api");
} else {
  run("npm run build -w @stackframe/web");
}
