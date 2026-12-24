import type { IncomingMessage, ServerResponse } from "node:http";
import { createApp } from "./bootstrap.js";
import { loadEnv } from "./config/env.js";

type RequestListener = (req: IncomingMessage, res: ServerResponse) => void;

/**
 * Entry point for serverless hosting (Vercel). The Nest app is built once per
 * instance and reused for every request that instance serves; `main.ts` remains
 * the entry point for a normal long-running server (local dev, Docker).
 */
let listener: Promise<RequestListener> | undefined;

async function build(): Promise<RequestListener> {
  const app = await createApp(loadEnv());
  await app.init();
  return app.getHttpAdapter().getInstance() as RequestListener;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  listener ??= build().catch((error: unknown) => {
    listener = undefined; // let the next request retry, e.g. after a transient database error
    throw error;
  });
  const handle = await listener;
  handle(req, res);
}
