import { expect, test } from "@playwright/test";
import { newUser } from "./fixtures";

// Workflows 1–3: sign up, create a workspace, create a board.
test("a new user signs up, creates a workspace and a first board", async ({ page }) => {
  const user = newUser("Founder");

  await page.goto("/app");
  await expect(page).toHaveURL(/\/sign-in/);

  await page.goto("/sign-up");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await page.getByLabel("Name").fill(user.name);
  await page.getByLabel("Email").fill(user.email);
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page).toHaveURL(/\/app\/onboarding/);
  await expect(page.getByRole("heading", { name: /Name your workspace/ })).toBeVisible();
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByText("Enter a workspace name").or(page.locator("#ws-error"))).toBeVisible();

  await page.getByLabel("Workspace name").fill("Payments guild");
  await page.getByRole("radio", { name: /Client work/ }).click();
  await page.getByRole("button", { name: "Create workspace" }).click();

  await expect(page.getByRole("heading", { name: "Now, your first board." })).toBeVisible();
  await page.getByRole("button", { name: "Checkout flow" }).click();
  await page.getByRole("button", { name: "Create board and open it" }).click();

  await expect(page).toHaveURL(/\/app\/[^/]+\/boards\/[^/]+$/);
  await expect(page.getByRole("button", { name: "Checkout flow" })).toBeVisible(); // board title, renamable
  await expect(page.getByTestId("empty-canvas")).toBeVisible();

  // The workspace and board show up on the dashboard.
  await page.getByRole("link", { name: /Back to Payments guild/ }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`Hello, ${user.name.split(" ")[0]}`) })).toBeVisible();
  await expect(page.getByTestId("board-card")).toHaveCount(1);
  await expect(page.getByTestId("activity-feed")).toContainText("created board");
});
