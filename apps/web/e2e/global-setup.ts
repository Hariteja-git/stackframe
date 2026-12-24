import { API_URL } from "./fixtures";

/** Waits for the API (started alongside the web app) and checks it runs the auth double the tests need. */
export default async function globalSetup() {
  const deadline = Date.now() + 120_000;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${API_URL}/health`);
      if (res.ok) {
        const health = (await res.json()) as { authMode: string };
        if (health.authMode !== "dev") {
          throw new Error("E2E tests need AUTH_MODE=dev (and DEV_AUTH_SECRET) on the API. See docs/TESTING.md.");
        }
        return;
      }
    } catch (error) {
      lastError = error;
      if (error instanceof Error && error.message.includes("AUTH_MODE")) throw error;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`API did not become healthy at ${API_URL}: ${String(lastError)}`);
}
