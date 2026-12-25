import { expect, test } from "@playwright/test";
import { addMember, newUser, seedBoard, signIn } from "./fixtures";

// Members stay members after leaving, but the counts show who is actually here.
test("members show as online while the app is open and offline after signing out", async ({ page, context, baseURL, request, browser }) => {
  const ownerToken = await signIn(context, baseURL!, newUser("Owner"));
  const seed = await seedBoard(request, ownerToken, "Presence");

  const guest = newUser("Guest");
  const guestCtx = await browser.newContext();
  const guestToken = await signIn(guestCtx, baseURL!, guest);
  await addMember(request, ownerToken, seed.workspaceId, guestToken, guest.email, "EDITOR");

  await page.goto(`/app/${seed.workspaceId}/members`);
  const guestRow = page.getByTestId("member-row").filter({ hasText: guest.name });
  await expect(page.getByRole("heading", { name: "2 members · 1 online" })).toBeVisible();
  await expect(guestRow.getByTestId("member-presence")).toHaveText("Offline");

  // The guest opens the app: their heartbeat marks them online.
  const guestPage = await guestCtx.newPage();
  await guestPage.goto(`/app/${seed.workspaceId}`);
  await expect(guestPage.getByText("2 members · 2 online")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "2 members · 2 online" })).toBeVisible();
  await expect(guestRow.getByTestId("member-presence")).toHaveText("Online now");

  // Signing out ends presence at once; membership stays.
  await guestPage.getByTestId("account-menu").click();
  await guestPage.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(guestPage).toHaveURL(/\/$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "2 members · 1 online" })).toBeVisible();
  await expect(guestRow.getByTestId("member-presence")).toHaveText(/^Last active/);

  await page.goto(`/app/${seed.workspaceId}`);
  await expect(page.getByText("2 members · 1 online")).toBeVisible();
  await guestCtx.close();
});
