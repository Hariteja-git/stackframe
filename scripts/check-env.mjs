#!/usr/bin/env node
/**
 * Checks the root .env for the variables Stackframe needs and explains what is
 * missing. Prints variable names and status only, never values.
 *
 *   npm run env:check
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envFile = path.join(root, ".env");

if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
} else {
  console.log("No .env file found. Copy .env.example to .env first:\n  cp .env.example .env\n");
}

const env = process.env;
const isSet = (name) => Boolean(env[name]) && !env[name].startsWith("YOUR_");
const authMode = env.AUTH_MODE === "dev" ? "dev" : "clerk";

/** @type {{ name: string; required: boolean; why: string; check?: (v: string) => string | null }[]} */
const checks = [
  { name: "DATABASE_URL", required: true, why: "PostgreSQL connection (Prisma Postgres in production, docker compose locally)", check: (v) =>
      v.startsWith("prisma+postgres://")
        ? "use Prisma Postgres's direct connection string (postgres://…), not the prisma+postgres:// Accelerate URL"
        : /^postgres(ql)?:\/\//.test(v)
          ? null
          : "should start with postgres:// or postgresql://",
  },
  { name: "NEXT_PUBLIC_APP_URL", required: false, why: "public URL of the web app (default http://localhost:3000)" },
  { name: "NEXT_PUBLIC_API_URL", required: false, why: "public URL of the API (default http://localhost:4000)" },
  { name: "WEB_ORIGIN", required: false, why: "allowed CORS origin(s) for the API, comma separated (default http://localhost:3000)" },
  { name: "LIVEBLOCKS_SECRET_KEY", required: false, why: "realtime collaboration; without it boards run in single-user mode", check: (v) => (v.startsWith("sk_") ? null : "should start with sk_") },
];

if (authMode === "clerk") {
  checks.push(
    { name: "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", required: true, why: "Clerk sign-in in the browser", check: (v) => (v.startsWith("pk_") ? null : "should start with pk_") },
    { name: "CLERK_SECRET_KEY", required: true, why: "Clerk session verification on the server", check: (v) => (v.startsWith("sk_") ? null : "should start with sk_") },
  );
} else {
  checks.push({
    name: "DEV_AUTH_SECRET",
    required: true,
    why: "signs development sessions (TEST DOUBLE, never for real users)",
    check: (v) => (v.length >= 32 ? null : "must be at least 32 characters"),
  });
}

let problems = 0;
console.log(`Auth mode: ${authMode}${authMode === "dev" ? " (development sign-in test double)" : ""}\n`);
for (const c of checks) {
  const value = env[c.name];
  let status;
  if (!isSet(c.name)) {
    status = c.required ? "MISSING " : "not set ";
    if (c.required) problems++;
  } else {
    const issue = c.check?.(value);
    status = issue ? "INVALID " : "ok      ";
    if (issue) {
      problems++;
      status += `(${issue}) `;
    }
  }
  console.log(`  ${status} ${c.name.padEnd(36)} ${c.why}`);
}

if (authMode === "dev" && env.NODE_ENV === "production" && env.ALLOW_DEV_AUTH !== "true") {
  console.log("\n  AUTH_MODE=dev is refused when NODE_ENV=production. Use Clerk in production.");
  problems++;
}
if (env.NEXT_PUBLIC_AUTH_MODE && env.NEXT_PUBLIC_AUTH_MODE !== (env.AUTH_MODE ?? "clerk")) {
  console.log("\n  NEXT_PUBLIC_AUTH_MODE should match AUTH_MODE, or the web app and API will disagree about sign-in.");
  problems++;
}

console.log(problems ? `\n${problems} problem(s). See .env.example and docs/DEVELOPMENT.md.` : "\nEverything required is set.");
process.exit(problems ? 1 : 0);
