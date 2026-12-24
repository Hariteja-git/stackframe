import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against the real web app, the real API and a real
 * PostgreSQL database. Sign-in uses the development auth TEST DOUBLE
 * (AUTH_MODE=dev), because Clerk's hosted sign-in can't be automated without
 * real credentials. Every test creates its own uniquely named users and
 * workspaces, so runs don't depend on each other or need a database reset.
 */
const webUrl = process.env.E2E_WEB_URL ?? "http://localhost:3000";
const apiUrl = process.env.E2E_API_URL ?? "http://localhost:4000";
const root = path.resolve(__dirname, "../..");

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: webUrl,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, testIgnore: /mobile\.spec/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec/ },
  ],
  // Locally, already-running dev servers are reused. Otherwise (CI) both are started here, and
  // the run waits for each. The API runs compiled, without a file watcher: `node --watch` can
  // crash on Linux when the compiler rewrites files while it is still loading them.
  webServer: [
    {
      command: "npm run build -w @stackframe/api && npm run start -w @stackframe/api",
      cwd: root,
      url: `${apiUrl}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: "pipe",
    },
    {
      command: "npm run dev -w @stackframe/web",
      cwd: root,
      url: webUrl,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
