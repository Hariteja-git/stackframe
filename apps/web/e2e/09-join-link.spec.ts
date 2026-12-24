import { expect, test } from "@playwright/test";
import { newUser, openBoard, seedBoard, signIn } from "./fixtures";

// Meeting-style invitations: share a link, the guest waits, the owner lets them in.
test("a guest opens a join link, waits, and is let in from the board", async ({ page, context, baseURL, request, browser }) => {
  const ownerToken = await signIn(context, baseURL!, newUser("Host"));
  const seed = await seedBoard(request, ownerToken, "Planning", "PRIVATE");
  await openBoard(page, seed.boardUrl);

  await page.getByTestId("share-button").click();
  const section = page.getByTestId("board-join-link");
  await section.getByRole("button", { name: "Turn on the join link" }).click();
  const link = await section.getByLabel("Join link to this board").inputValue();
  expect(link).toContain(`/join/`);
  expect(link).toContain(`?board=${seed.boardId}`);
  await page.keyboard.press("Escape");

  const guestCtx = await browser.newContext();
  const guest = newUser("Guest");
  await signIn(guestCtx, baseURL!, guest);
  const guestPage = await guestCtx.newPage();
  await guestPage.goto(link);
  await guestPage.getByTestId("ask-to-join").click();
  await expect(guestPage.getByTestId("waiting-room")).toContainText("Waiting to be let in");

  // The host sees the waiting room on the board itself.
  await page.getByTestId("waiting-room-button").click();
  const row = page.getByTestId("join-request");
  await expect(row).toContainText(guest.email);
  await expect(row).toContainText("for Planning");
  await row.getByRole("button", { name: "Admit" }).click();
  await expect(page.getByTestId("waiting-room-button")).toHaveCount(0);

  // The guest lands on the private board the link pointed at.
  await expect(guestPage).toHaveURL(new RegExp(`/boards/${seed.boardId}$`));
  await expect(guestPage.getByTestId("canvas")).toBeVisible();
  await guestCtx.close();
});

test("turning the join link off stops it working, and denied guests are told", async ({ page, context, baseURL, request, browser }) => {
  const token = await signIn(context, baseURL!, newUser("Admin"));
  const seed = await seedBoard(request, token);

  await page.goto(`/app/${seed.workspaceId}/members`);
  const card = page.getByTestId("join-link-card");
  await card.getByRole("switch", { name: "Join link" }).click();
  const link = await card.getByLabel("Join link address").inputValue();

  const guestCtx = await browser.newContext();
  await signIn(guestCtx, baseURL!, newUser("Visitor"));
  const guestPage = await guestCtx.newPage();
  await guestPage.goto(link);
  await guestPage.getByTestId("ask-to-join").click();
  await expect(guestPage.getByTestId("waiting-room")).toBeVisible();

  await page.getByTestId("waiting-list").getByRole("button", { name: "Deny" }).click();
  await expect(guestPage.getByTestId("join-denied")).toBeVisible();

  await card.getByRole("switch", { name: "Join link" }).click();
  await expect(card.getByLabel("Join link address")).toHaveCount(0);
  await guestPage.goto(link);
  await expect(guestPage.getByTestId("join-link-unavailable")).toBeVisible();
  await guestCtx.close();
});
