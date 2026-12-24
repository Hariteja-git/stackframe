import { expect, test } from "@playwright/test";
import { expectSaved, newUser, openBoard, seedBoard, signIn } from "./fixtures";

// Workflows 13–14: save a snapshot, change the board, restore the snapshot.
test("save a snapshot and restore it after changes", async ({ page, context, baseURL, request }) => {
  const token = await signIn(context, baseURL!, newUser("Historian"));
  const seed = await seedBoard(request, token);
  await openBoard(page, seed.boardUrl);

  await page.getByTestId("add-service").click();
  await page.getByTestId("inspector").getByLabel("Name").fill("Legacy monolith");
  await expectSaved(page);

  await page.getByTestId("panel-history").click();
  const panel = page.getByTestId("history-panel");
  await expect(panel.getByText("No snapshots yet")).toBeVisible();
  await panel.getByLabel("Snapshot name").fill("Before the split");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByTestId("snapshot-item")).toContainText("Before the split");

  // Change the board: delete the monolith, add two services.
  await page.locator(".react-flow__node").first().click();
  await page.keyboard.press("Delete");
  await page.getByTestId("add-service").click();
  await page.getByTestId("add-service").click();
  await expect(page.locator(".react-flow__node")).toHaveCount(2);
  await expectSaved(page);

  await page.getByTestId("panel-history").click();
  await page.getByTestId("panel-history").click();
  await page.getByTestId("snapshot-item").filter({ hasText: "Before the split" }).click();
  const view = page.getByTestId("snapshot-view");
  await expect(view).toContainText("Bring back");
  await expect(view).toContainText("Legacy monolith");
  await view.getByTestId("restore-snapshot").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Restore" }).click();

  await expect(page.locator(".react-flow__node")).toHaveCount(1);
  await expect(page.locator(".react-flow__node")).toContainText("Legacy monolith");
  // The pre-restore state was kept as its own snapshot.
  await expect(page.getByTestId("snapshot-item").filter({ hasText: /Before restoring/ })).toBeVisible();

  await page.reload();
  await expect(page.locator(".react-flow__node")).toHaveCount(1);
  await expect(page.locator(".react-flow__node")).toContainText("Legacy monolith");
});
