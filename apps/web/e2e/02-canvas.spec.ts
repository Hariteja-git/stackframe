import { expect, test } from "@playwright/test";
import { api, connectNodes, expectSaved, newUser, nodeIds, openBoard, seedBoard, signIn } from "./fixtures";

// Workflows 4–8: add a service and a database, connect them, edit properties, save and reload.
test("build a small architecture, then reload it", async ({ page, context, baseURL, request }) => {
  const token = await signIn(context, baseURL!, newUser("Architect"));
  const seed = await seedBoard(request, token, "Orders");
  await openBoard(page, seed.boardUrl);
  await expect(page.getByTestId("empty-canvas")).toBeVisible();

  await page.getByTestId("add-service").click();
  await expect(page.getByTestId("inspector")).toBeVisible();
  await page.getByTestId("inspector").getByLabel("Name").fill("Orders API");
  await page.getByTestId("inspector").getByLabel("Technology").fill("NestJS");
  await page.getByTestId("inspector").getByLabel("Responsibilities").fill("Validate carts\nTake payment");

  await page.getByTestId("add-database").click();
  await page.getByTestId("inspector").getByLabel("Name").fill("orders-db");
  await page.getByTestId("inspector").getByLabel("Tables or collections").fill("orders\norder_items");

  // Wait for the edits to land on the canvas before drawing the connection.
  await expect(page.locator(".react-flow__node").filter({ hasText: "order_items" })).toBeVisible();
  const [serviceId, databaseId] = await nodeIds(page);
  await connectNodes(page, serviceId!, databaseId!);
  await expect(page.locator(".react-flow__edge")).toHaveCount(1);

  // Change the relationship in the edge inspector.
  await page.locator(".react-flow__edge").first().click({ force: true });
  await expect(page.getByTestId("edge-inspector")).toBeVisible();
  await page.getByTestId("edge-inspector").getByRole("button", { name: "Writes to" }).click();
  await expect(page.locator("[data-testid^=edge-label-]")).toContainText(/writes/i);

  await expectSaved(page);
  await page.reload();
  await expect(page.locator(".react-flow__node")).toHaveCount(2);
  await expect(page.locator(".react-flow__node").filter({ hasText: "Orders API" })).toContainText("NestJS");
  await expect(page.locator(".react-flow__node").filter({ hasText: "orders-db" })).toBeVisible();
  await expect(page.locator(".react-flow__edge")).toHaveCount(1);
  await expect(page.locator("[data-testid^=edge-label-]")).toContainText(/writes/i);
});

test("keyboard shortcuts, undo, duplicate, delete and search", async ({ page, context, baseURL, request }) => {
  const token = await signIn(context, baseURL!, newUser("Keys"));
  const seed = await seedBoard(request, token);
  await openBoard(page, seed.boardUrl);

  const pane = page.locator(".react-flow__pane");
  await pane.hover({ position: { x: 300, y: 300 } });
  await page.keyboard.press("q");
  await expect(page.locator(".react-flow__node")).toHaveCount(1);
  await expect(page.getByTestId("node-queue")).toBeVisible();

  await page.getByTestId("undo").click();
  await expect(page.locator(".react-flow__node")).toHaveCount(0);
  await page.getByTestId("redo").click();
  await expect(page.locator(".react-flow__node")).toHaveCount(1);

  await page.getByTestId("node-queue").click();
  await page.keyboard.press("Control+d");
  await expect(page.locator(".react-flow__node")).toHaveCount(2);
  await page.keyboard.press("Delete");
  await expect(page.locator(".react-flow__node")).toHaveCount(1);

  await page.getByTestId("add-external").click();
  await page.getByTestId("inspector").getByLabel("Provider").fill("Stripe");
  await page.keyboard.press("Escape");
  await page.locator(".react-flow__pane").click({ position: { x: 50, y: 50 } });
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder(/Find a service/).fill("stripe");
  await page.getByRole("option", { name: /Stripe/ }).click();
  await expect(page.locator(".react-flow__node.selected")).toContainText("Stripe");

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Shift+?");
  await expect(page.getByRole("dialog", { name: /Keyboard shortcuts/ })).toBeVisible();
});

test("Leave saves pending changes and returns to the workspace page", async ({ page, context, baseURL, request }) => {
  const token = await signIn(context, baseURL!, newUser("Leaver"));
  const seed = await seedBoard(request, token);
  await openBoard(page, seed.boardUrl);

  await page.getByTestId("add-service").click();
  await page.getByTestId("inspector").getByLabel("Name").fill("Last-second service");
  await page.getByTestId("inspector").getByLabel("Name").blur();
  // Leave immediately, well inside the autosave delay.
  await page.getByTestId("leave-board").click();

  await expect(page).toHaveURL(new RegExp(`/app/${seed.workspaceId}$`));
  const board = await api<{ document: { nodes: { data: { name?: string } }[] } }>(request, token, "GET", `/boards/${seed.boardId}`);
  expect(board.document.nodes.map((n) => n.data.name)).toContain("Last-second service");
});
