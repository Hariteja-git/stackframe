import { expect, test, type Page } from "@playwright/test";
import { newUser, seedBoard, signIn } from "./fixtures";

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test("landing page fits a phone screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByTestId("hero-canvas").locator(".react-flow__node").first()).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("workspace navigation works on a phone", async ({ page, context, baseURL, request }) => {
  const token = await signIn(context, baseURL!, newUser("Phone"));
  const seed = await seedBoard(request, token, "Pocket board");
  await page.goto(`/app/${seed.workspaceId}`);
  await expect(page.getByTestId("board-card")).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Members" }).click();
  await expect(page.getByRole("heading", { name: "Members" })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.goto(seed.boardUrl);
  await expect(page.getByTestId("canvas")).toBeVisible();
  await expect(page.getByRole("toolbar", { name: "Canvas tools" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
