import { expect, test } from "@playwright/test";
import { expectSaved, newUser, openBoard, seedBoard, signIn } from "./fixtures";

test("empty and error states", async ({ page, context, baseURL, request }) => {
  const token = await signIn(context, baseURL!, newUser("States"));
  const seed = await seedBoard(request, token);

  await openBoard(page, seed.boardUrl);
  await expect(page.getByTestId("empty-canvas")).toBeVisible();
  await page.getByTestId("panel-decisions").click();
  await expect(page.getByText("No decisions recorded")).toBeVisible();

  await page.goto(`/app/${seed.workspaceId}/boards/doesnotexist0000000000000`);
  await expect(page.getByTestId("board-unavailable")).toBeVisible();

  await page.goto(`/app/doesnotexist0000000000000`);
  await expect(page.getByRole("heading", { name: "Workspace not found" })).toBeVisible();

  await page.goto("/invite/not-a-real-invitation-token-000000");
  await expect(page.getByRole("heading", { name: "This invitation doesn't work" })).toBeVisible();

  await page.goto("/share/not-a-real-share-token-000000000");
  await expect(page.getByTestId("share-unavailable")).toBeVisible();
});

test("edits made offline are saved after reconnecting", async ({ page, context, baseURL, request }) => {
  const token = await signIn(context, baseURL!, newUser("Offline"));
  const seed = await seedBoard(request, token);
  await openBoard(page, seed.boardUrl);

  await context.setOffline(true);
  await page.getByTestId("add-note").click();
  await expect(page.getByTestId("save-state")).toHaveText(/Couldn't save/, { timeout: 15_000 });

  await context.setOffline(false);
  await expectSaved(page);
  await page.reload();
  await expect(page.locator(".react-flow__node")).toHaveCount(1);
});

test("decision records can be written and linked to a node", async ({ page, context, baseURL, request }) => {
  const token = await signIn(context, baseURL!, newUser("Decider"));
  const seed = await seedBoard(request, token);
  await openBoard(page, seed.boardUrl);

  await page.getByTestId("add-queue").click();
  await page.getByTestId("inspector").getByLabel("Name").fill("order-events");
  await page.getByTestId("panel-decisions").click();
  const panel = page.getByTestId("decisions-panel");
  await panel.getByLabel("Decision title").fill("Which broker for order events?");
  await panel.getByRole("button", { name: "Record" }).click();

  const editor = page.getByTestId("decision-editor");
  await expect(editor.getByText("order-events")).toBeVisible(); // linked to the selected node
  await editor.getByLabel("Alternatives (one per line)").fill("Kafka\nRedis Streams");
  await editor.getByLabel("Final decision").fill("Redis Streams");
  await editor.getByLabel("Final decision").blur();
  await editor.getByLabel("Status").click();
  await page.getByRole("option", { name: "Accepted" }).click();
  await editor.getByRole("button", { name: "Back to decisions" }).click();

  const item = page.getByTestId("decision-item");
  await expect(item).toContainText("Which broker for order events?");
  await expect(item).toContainText("Accepted");
  await expect(item).toContainText("Redis Streams");
});

test("keyboard users can reach and operate the canvas tools", async ({ page, context, baseURL, request }) => {
  const token = await signIn(context, baseURL!, newUser("Keyboard"));
  const seed = await seedBoard(request, token);
  await openBoard(page, seed.boardUrl);

  await page.getByTestId("add-service").focus();
  await expect(page.getByTestId("add-service")).toBeFocused();
  const outline = await page.getByTestId("add-service").evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
  await page.keyboard.press("Enter");
  await expect(page.locator(".react-flow__node")).toHaveCount(1);
  await expectSaved(page);
});

test("an owner renames and deletes a workspace with confirmation", async ({ page, context, baseURL, request }) => {
  const token = await signIn(context, baseURL!, newUser("Cleaner"));
  const seed = await seedBoard(request, token);
  await page.goto(`/app/${seed.workspaceId}/settings`);

  await page.getByRole("textbox", { name: "Workspace name" }).fill("Renamed space");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByTestId("workspace-switcher")).toContainText("Renamed space");

  await page.getByRole("button", { name: "Delete workspace" }).click();
  const confirm = page.getByTestId("confirm-delete-workspace");
  await expect(confirm).toBeDisabled();
  await page.getByLabel(/to confirm/).fill("Renamed space");
  await confirm.click();
  await expect(page).toHaveURL(/\/app\/onboarding/);
});

test("multi-line fields grow with their text instead of scrolling", async ({ page, context, baseURL, request }) => {
  const token = await signIn(context, baseURL!, newUser("Writer"));
  const seed = await seedBoard(request, token);
  await openBoard(page, seed.boardUrl);
  await page.getByTestId("add-api").click();

  const field = page.getByTestId("inspector").getByLabel("Response");
  const before = await field.evaluate((el) => el.getBoundingClientRect().height);
  await field.fill("201 Created with the new order, its line items, totals, the payment intent and a link to track delivery. ".repeat(4));
  const after = await field.evaluate((el) => ({
    height: el.getBoundingClientRect().height,
    hiddenOverflow: el.scrollHeight - el.clientHeight,
    resize: getComputedStyle(el).resize,
  }));
  expect(after.height).toBeGreaterThan(before * 2);
  expect(after.hiddenOverflow).toBeLessThanOrEqual(1); // all text visible, no inner scrollbar
  expect(after.resize).toBe("none");

  // And it shrinks back when the text is shortened.
  await field.fill("201 Created");
  await expect.poll(() => field.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThanOrEqual(before + 1);
});
