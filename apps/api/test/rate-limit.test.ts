import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { RateLimitStore } from "../src/common/rate-limit/rate-limit.store.js";
import { createTestApp, resetDatabase, testEnv, type TestContext } from "./helpers.js";

// Two store objects over one database stand in for two serverless instances of the API.
describe("Postgres rate-limit store", () => {
  let ctx: TestContext;
  let first: RateLimitStore;
  let second: RateLimitStore;

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDatabase(ctx.prisma);
    first = new RateLimitStore(ctx.prisma);
    second = new RateLimitStore(ctx.prisma);
  });
  afterAll(() => ctx.close());

  it("shares one count across instances", async () => {
    const hits = [];
    for (let i = 0; i < 4; i++) hits.push((await (i % 2 ? second : first).hit("route:user:a", 60_000)).hits);
    expect(hits).toEqual([1, 2, 3, 4]);
  });

  it("keeps separate counts per key", async () => {
    expect((await first.hit("route:user:b", 60_000)).hits).toBe(1);
    expect((await first.hit("other-route:user:a", 60_000)).hits).toBe(1);
  });

  it("counts concurrent requests exactly", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? second : first).hit("route:user:c", 60_000)));
    expect(results.map((r) => r.hits).sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(results.every((r) => r.secondsLeft > 0 && r.secondsLeft <= 60)).toBe(true);
  });

  it("starts a fresh window once the old one ends", async () => {
    await first.hit("route:user:d", 200);
    expect((await first.hit("route:user:d", 200)).hits).toBe(2);
    await new Promise((resolve) => setTimeout(resolve, 300)); // let the 200 ms window lapse
    expect((await second.hit("route:user:d", 200)).hits).toBe(1);
  });
});

// The guard is off in the test environment, so this app runs as "development".
describe("rate-limit guard", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp(testEnv({ NODE_ENV: "development" }));
    await resetDatabase(ctx.prisma);
  });
  afterAll(() => ctx.close());

  it("answers 429 with Retry-After once a route's limit is used up", async () => {
    const server = ctx.app.getHttpServer();
    const preview = () => request(server).get("/join/abcdefghijklmnopqrstuvwxyz012345"); // limit: 30 per minute
    for (let i = 0; i < 30; i++) {
      const res = await preview();
      expect(res.status).toBe(404);
      expect(res.headers["x-ratelimit-remaining"]).toBe(String(29 - i));
    }
    const blocked = await preview();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("rate_limited");
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("never limits the health check", async () => {
    const res = await request(ctx.app.getHttpServer()).get("/health");
    expect(res.status).toBe(200);
    expect(res.headers["x-ratelimit-limit"]).toBeUndefined();
  });
});
