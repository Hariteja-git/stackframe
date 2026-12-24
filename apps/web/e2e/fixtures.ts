import { expect, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";

export const API_URL = process.env.E2E_API_URL ?? "http://localhost:4000";

export interface TestUser {
  name: string;
  email: string;
}

export function newUser(label: string): TestUser {
  const id = randomBytes(4).toString("hex");
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return { name: `${label} ${id}`, email: `${slug}-${id}@e2e.stackframe.test` };
}

/** Signs a browser context in through the dev-auth TEST DOUBLE and returns the bearer token it set. */
export async function signIn(context: BrowserContext, baseURL: string, user: TestUser): Promise<string> {
  const res = await context.request.post(`${baseURL}/api/dev-auth`, { data: user });
  expect(res.ok(), await res.text()).toBeTruthy();
  const cookie = (await context.cookies(baseURL)).find((c) => c.name === "sf_dev_session");
  expect(cookie, "dev session cookie").toBeTruthy();
  return decodeURIComponent(cookie!.value);
}

/** Calls the API directly, for test setup that isn't what the test is about. */
export async function api<T>(request: APIRequestContext, token: string, method: string, path: string, body?: unknown): Promise<T> {
  const res = await request.fetch(`${API_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    data: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok()) throw new Error(`${method} ${path} → ${res.status()}: ${await res.text()}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export async function apiStatus(request: APIRequestContext, token: string, method: string, path: string, body?: unknown): Promise<number> {
  const res = await request.fetch(`${API_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    data: body === undefined ? undefined : JSON.stringify(body),
  });
  return res.status();
}

export interface Seed {
  token: string;
  workspaceId: string;
  boardId: string;
  boardUrl: string;
}

/** Creates a workspace and an empty board for an already signed-in user. */
export async function seedBoard(request: APIRequestContext, token: string, boardName = "E2E board", visibility: "WORKSPACE" | "PRIVATE" = "WORKSPACE"): Promise<Seed> {
  const ws = await api<{ id: string }>(request, token, "POST", "/workspaces", { name: `E2E ${randomBytes(3).toString("hex")}`, type: "TEAM" });
  const board = await api<{ id: string }>(request, token, "POST", `/workspaces/${ws.id}/boards`, { name: boardName, visibility });
  return { token, workspaceId: ws.id, boardId: board.id, boardUrl: `/app/${ws.id}/boards/${board.id}` };
}

/** Adds a member to a workspace through the real invitation flow (create + accept). */
export async function addMember(request: APIRequestContext, ownerToken: string, workspaceId: string, memberToken: string, email: string, role: "ADMIN" | "EDITOR" | "VIEWER") {
  const invitation = await api<{ url: string }>(request, ownerToken, "POST", `/workspaces/${workspaceId}/invitations`, { email, role });
  const token = invitation.url.split("/invite/")[1]!;
  await api(request, memberToken, "POST", "/invitations/accept", { token });
}

export async function openBoard(page: Page, url: string) {
  await page.goto(url);
  await expect(page.getByTestId("canvas")).toBeVisible();
  await expect(page.locator(".react-flow__renderer")).toBeVisible();
}

export async function expectSaved(page: Page) {
  await expect(page.getByTestId("save-state")).toHaveText("Saved", { timeout: 15_000 });
}

/** Drags a connection from one node's handle to the nearest handle of another node, as a person would. */
export async function connectNodes(page: Page, from: string, to: string) {
  const source = page.locator(`.react-flow__node[data-id="${from}"]`);
  const target = page.locator(`.react-flow__node[data-id="${to}"]`);
  const s = await source.boundingBox();
  const t = await target.boundingBox();
  if (!s || !t) throw new Error("nodes not visible");
  const targetIsRight = t.x > s.x;
  const sourceHandle = await source.locator(targetIsRight ? ".react-flow__handle-right" : ".react-flow__handle-left").boundingBox();
  const targetHandle = await target.locator(targetIsRight ? ".react-flow__handle-left" : ".react-flow__handle-right").boundingBox();
  if (!sourceHandle || !targetHandle) throw new Error("handles not found");
  await source.hover();
  await page.mouse.move(sourceHandle.x + sourceHandle.width / 2, sourceHandle.y + sourceHandle.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetHandle.x + targetHandle.width / 2, targetHandle.y + targetHandle.height / 2, { steps: 15 });
  await page.mouse.up();
}

export async function nodeIds(page: Page): Promise<string[]> {
  return page.locator(".react-flow__node").evaluateAll((els) => els.map((e) => e.getAttribute("data-id") ?? ""));
}
