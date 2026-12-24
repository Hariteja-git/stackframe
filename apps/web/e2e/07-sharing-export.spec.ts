import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { api, newUser, openBoard, seedBoard, signIn } from "./fixtures";

const DOC = {
  version: 1,
  nodes: [
    { id: "web", type: "client", position: { x: 0, y: 0 }, data: { name: "Web", platform: "Web", responsibilities: [] } },
    { id: "db", type: "database", position: { x: 400, y: 0 }, data: { name: "main", engine: "PostgreSQL", tables: [], relationships: "" } },
  ],
  edges: [{ id: "e1", source: "web", target: "db", type: "relation", data: { relation: "reads", label: "" } }],
};

test("a read-only link works while it's on, and stops when it's turned off", async ({ page, context, baseURL, request, browser }) => {
  const token = await signIn(context, baseURL!, newUser("Sharer"));
  const seed = await seedBoard(request, token, "Public map");
  await api(request, token, "PUT", `/boards/${seed.boardId}/document`, { document: DOC });

  await openBoard(page, seed.boardUrl);
  await page.getByTestId("share-button").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("switch", { name: "Read-only link" }).click();
  const link = await dialog.getByLabel("Share link").inputValue();
  expect(link).toMatch(/\/share\/[A-Za-z0-9_-]{20,}$/);

  const anon = await browser.newContext();
  const anonPage = await anon.newPage();
  await anonPage.goto(link);
  await expect(anonPage.getByTestId("shared-canvas").locator(".react-flow__node")).toHaveCount(2);
  await expect(anonPage.getByText("View only")).toBeVisible();

  await dialog.getByRole("switch", { name: "Read-only link" }).click();
  await expect(dialog.getByLabel("Share link")).toHaveCount(0);
  await anonPage.reload();
  await expect(anonPage.getByTestId("share-unavailable")).toBeVisible();
  await anon.close();
});

test("export the board as Mermaid", async ({ page, context, baseURL, request }) => {
  const token = await signIn(context, baseURL!, newUser("Exporter"));
  const seed = await seedBoard(request, token, "Exported");
  await api(request, token, "PUT", `/boards/${seed.boardId}/document`, { document: DOC });
  await openBoard(page, seed.boardUrl);

  await page.getByTestId("export-menu").click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /Download Mermaid/ }).click();
  const file = await (await download).path();
  const source = await readFile(file!, "utf8");
  expect(source).toContain("flowchart");
  expect(source).toContain("Web");
  expect(source).toContain("main");

  // Reopen only once the first menu has finished closing; a click during its close
  // animation is swallowed (seen on slower CI machines).
  await expect(page.getByRole("menu")).toBeHidden();
  await page.getByTestId("export-menu").click();
  await expect(page.getByRole("menu")).toBeVisible();
  const png = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /PNG/ }).click();
  expect((await png).suggestedFilename()).toMatch(/\.png$/);
});
