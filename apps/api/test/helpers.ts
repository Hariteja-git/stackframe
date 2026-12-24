import path from "node:path";
import { config } from "dotenv";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { signDevToken, devSubjectFor } from "@stackframe/shared/dev-token";
import { createApp } from "../src/bootstrap.js";
import { loadEnv, type Env } from "../src/config/env.js";
import { PrismaService } from "../src/prisma/prisma.service.js";

config({ path: path.resolve(import.meta.dirname, "../../../.env"), quiet: true });

export const TEST_SECRET = "integration-test-secret-integration-test-secret";

export function testEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv({
    NODE_ENV: "test",
    DATABASE_URL: process.env.TEST_DATABASE_URL,
    AUTH_MODE: "dev",
    DEV_AUTH_SECRET: TEST_SECRET,
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    WEB_ORIGIN: "http://localhost:3000",
    ...overrides,
  });
}

export interface TestContext {
  app: INestApplication;
  prisma: PrismaService;
  close(): Promise<void>;
}

export async function createTestApp(env: Env = testEnv()): Promise<TestContext> {
  const app = await createApp(env);
  await app.init();
  const prisma = app.get(PrismaService);
  return { app, prisma, close: () => app.close() };
}

/** Deletes all rows so each test file starts from an empty database. */
export async function resetDatabase(prisma: PrismaService): Promise<void> {
  const [{ db }] = await prisma.client.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
  if (!db.endsWith("_test")) throw new Error(`Refusing to truncate non-test database "${db}"`);
  await prisma.client.$executeRawUnsafe(`
    TRUNCATE "RateLimit", "JoinRequest", "Notification", "Activity", "DecisionContributor", "TechnicalDecision", "CommentReply", "Comment",
      "BoardSnapshot", "BoardPermission", "Board", "Invitation", "WorkspaceMember", "Workspace", "UserProfile" CASCADE
  `);
}

export function tokenFor(name: string, email = `${name.toLowerCase()}@example.test`): string {
  return signDevToken({ sub: devSubjectFor(email), email, name }, TEST_SECRET);
}

/** A tiny client that sends every request as one user. */
export function as(app: INestApplication, name: string, email?: string) {
  const token = tokenFor(name, email);
  const agent = request(app.getHttpServer());
  const auth = { Authorization: `Bearer ${token}` };
  return {
    email: email ?? `${name.toLowerCase()}@example.test`,
    get: (url: string) => agent.get(url).set(auth),
    post: (url: string, body?: object) => agent.post(url).set(auth).send(body ?? {}),
    put: (url: string, body?: object) => agent.put(url).set(auth).send(body ?? {}),
    patch: (url: string, body?: object) => agent.patch(url).set(auth).send(body ?? {}),
    delete: (url: string, body?: object) => agent.delete(url).set(auth).send(body ?? {}),
  };
}

export const sampleDocument = {
  version: 1,
  nodes: [
    {
      id: "svc",
      type: "service",
      position: { x: 0, y: 0 },
      data: { name: "Orders", description: "", technology: "NestJS", owner: "", responsibilities: [] },
    },
    {
      id: "db",
      type: "database",
      position: { x: 320, y: 0 },
      data: { name: "orders_db", engine: "PostgreSQL", tables: ["orders"], relationships: "" },
    },
  ],
  edges: [{ id: "e1", source: "svc", target: "db", type: "relation", data: { relation: "writes", label: "" } }],
};
