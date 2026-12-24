import { existsSync } from "node:fs";
import path from "node:path";
import { Logger } from "@nestjs/common";
import { createApp } from "./bootstrap.js";
import { loadEnv } from "./config/env.js";

// One root .env configures the monorepo locally. Hosts like CI and Docker pass real environment
// variables instead and have no file; values already in the environment are never overridden.
// Loaded here rather than with `node --env-file-if-exists`, which makes `node --watch` crash
// on Linux when the file is missing.
const rootEnv = path.resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

async function main() {
  const env = loadEnv();
  const app = await createApp(env);
  await app.listen(env.API_PORT);
  new Logger("Stackframe").log(
    `API listening on http://localhost:${env.API_PORT} (auth: ${env.AUTH_MODE}, realtime: ${env.LIVEBLOCKS_SECRET_KEY ? "on" : "off"})`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
