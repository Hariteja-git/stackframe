import { Logger } from "@nestjs/common";
import { createApp } from "./bootstrap.js";
import { loadEnv } from "./config/env.js";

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
