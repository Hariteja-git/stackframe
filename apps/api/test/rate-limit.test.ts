import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresThrottlerStorage } from "../src/common/postgres-throttler.storage.js";
import { createTestApp, resetDatabase, type TestContext } from "./helpers.js";

// Two storage objects over one database stand in for two serverless instances of the API.
describe("Postgres rate-limit storage", () => {
  let ctx: TestContext;
  let first: PostgresThrottlerStorage;
  let second: PostgresThrottlerStorage;

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDatabase(ctx.prisma);
    first = new PostgresThrottlerStorage(ctx.prisma);
    second = new PostgresThrottlerStorage(ctx.prisma);
  });
  afterAll(() => ctx.close());

  it("shares one count across instances and blocks past the limit", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await (i % 2 ? second : first).increment("user:a", 60_000, 3, 60_000, "default"));
    expect(results.map((r) => r.totalHits)).toEqual([1, 2, 3, 4]);
    expect(results.map((r) => r.isBlocked)).toEqual([false, false, false, true]);
    expect(results[3]!.timeToBlockExpire).toBeGreaterThan(0);
    expect(results[3]!.timeToExpire).toBeLessThanOrEqual(60);
  });

  it("keeps separate counts per key and per named limit", async () => {
    expect((await first.increment("user:b", 60_000, 3, 60_000, "default")).totalHits).toBe(1);
    expect((await first.increment("user:a", 60_000, 3, 60_000, "burst")).totalHits).toBe(1);
  });

  it("counts concurrent requests exactly", async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => (i % 2 ? second : first).increment("user:c", 60_000, 100, 60_000, "default")),
    );
    expect(results.map((r) => r.totalHits).sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it("starts a fresh window once the old one ends", async () => {
    await first.increment("user:d", 200, 1, 200, "default");
    expect((await first.increment("user:d", 200, 1, 200, "default")).isBlocked).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 300)); // let the 200 ms window lapse
    const next = await second.increment("user:d", 200, 1, 200, "default");
    expect(next).toMatchObject({ totalHits: 1, isBlocked: false });
  });
});
