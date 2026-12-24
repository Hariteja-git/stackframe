import { expect, test } from "@playwright/test";
import { API_URL, addMember, newUser, openBoard, seedBoard, signIn } from "./fixtures";

// Workflows 9–10: invite a second member through the UI; they accept and join.
test("an owner invites a second member who joins the workspace", async ({ page, context, baseURL, request, browser }) => {
  const owner = newUser("Owner");
  const teammate = newUser("Teammate");
  const token = await signIn(context, baseURL!, owner);
  const seed = await seedBoard(request, token, "Shared board");

  await page.goto(`/app/${seed.workspaceId}/members`);
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(teammate.email);
  await page.getByTestId("create-invitation").click();
  const link = await page.getByTestId("invitation-link").getByRole("textbox").inputValue();
  expect(link).toMatch(/\/invite\/[A-Za-z0-9_-]{20,}$/);
  await expect(page.getByTestId("pending-invitation")).toContainText(teammate.email);

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await otherPage.goto(link);
  await expect(otherPage.getByRole("heading", { name: /E2E/ })).toBeVisible();
  await otherPage.getByRole("link", { name: "Sign in to accept" }).click();
  await otherPage.getByLabel("Name").fill(teammate.name);
  await otherPage.getByLabel("Email").fill(teammate.email);
  await otherPage.getByRole("button", { name: "Continue" }).click();
  await expect(otherPage).toHaveURL(/\/invite\//);
  await otherPage.getByTestId("accept-invitation").click();
  await expect(otherPage).toHaveURL(new RegExp(`/app/${seed.workspaceId}$`));
  await expect(otherPage.getByTestId("board-card")).toContainText("Shared board");

  // The owner sees the new member and a notification.
  await page.reload();
  await expect(page.getByTestId("member-row").filter({ hasText: teammate.email })).toBeVisible();
  await page.getByTestId("notifications").click();
  await expect(page.getByText(/joined/i).first()).toBeVisible();
  await other.close();
});

// Workflow 11: realtime collaboration. Needs a real Liveblocks secret key on the API.
test("both members see each other's edits in real time", async ({ page, context, baseURL, request, browser }) => {
  const health = (await (await request.get(`${API_URL}/health`)).json()) as { realtime: boolean };
  test.skip(!health.realtime, "LIVEBLOCKS_SECRET_KEY is not configured, so realtime collaboration can't be tested. See docs/TESTING.md.");

  const owner = newUser("Live owner");
  const editor = newUser("Live editor");
  const ownerToken = await signIn(context, baseURL!, owner);
  const seed = await seedBoard(request, ownerToken, "Live board");
  const other = await browser.newContext();
  const editorToken = await signIn(other, baseURL!, editor);
  await addMember(request, ownerToken, seed.workspaceId, editorToken, editor.email, "EDITOR");

  const otherPage = await other.newPage();
  await openBoard(page, seed.boardUrl);
  await openBoard(otherPage, seed.boardUrl);
  await expect(page.getByTestId("presence").locator("[data-slot=avatar]")).toHaveCount(2);

  await page.getByTestId("add-service").click();
  await page.getByTestId("inspector").getByLabel("Name").fill("Billing");
  await expect(otherPage.locator(".react-flow__node").filter({ hasText: "Billing" })).toBeVisible();

  await otherPage.getByTestId("add-database").click();
  await expect(page.locator(".react-flow__node")).toHaveCount(2);

  // Live cursors carry the person's name. Liveblocks hides a cursor when its window loses
  // focus, so the moving person's window is brought to the front, as it would be for a real user.
  await otherPage.bringToFront();
  const pane = otherPage.locator(".react-flow__pane");
  await pane.hover({ position: { x: 300, y: 300 } });
  await pane.hover({ position: { x: 340, y: 320 } });
  await expect(page.locator(".lb-react-flow-cursors").getByText(editor.name)).toBeVisible();
  await other.close();
});
