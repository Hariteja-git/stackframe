import { expect, test } from "@playwright/test";
import { newUser, openBoard, seedBoard, signIn } from "./fixtures";

// Workflow 12: comments on a node, replies and resolving.
test("comment on a node, reply and resolve the thread", async ({ page, context, baseURL, request }) => {
  const token = await signIn(context, baseURL!, newUser("Reviewer"));
  const seed = await seedBoard(request, token);
  await openBoard(page, seed.boardUrl);

  await page.getByTestId("add-service").click();
  await page.getByTestId("inspector").getByLabel("Name").fill("Inventory");
  await page.getByRole("button", { name: "Comment on this node" }).click();

  const panel = page.getByTestId("comments-panel");
  await expect(panel).toContainText("On Inventory");
  await panel.getByLabel("Comment on this node…").fill("Should stock reservations expire?");
  await panel.getByRole("button", { name: "Comment", exact: true }).click();
  const thread = panel.getByTestId("comment-thread");
  await expect(thread).toContainText("Should stock reservations expire?");
  await expect(page.getByTestId("panel-comments")).toContainText("1");

  await thread.getByRole("button", { name: "Reply" }).click();
  await thread.getByLabel("Reply…").fill("Yes, after 15 minutes.");
  await thread.getByRole("button", { name: "Reply" }).last().click();
  await expect(thread).toContainText("Yes, after 15 minutes.");

  await thread.getByRole("button", { name: "Resolve" }).click();
  await expect(panel.getByText("No open threads")).toBeVisible();
  await panel.getByRole("tab", { name: "resolved" }).click();
  await expect(panel.getByTestId("comment-thread")).toContainText("Should stock reservations expire?");

  // Comments survive a reload.
  await page.reload();
  await page.getByTestId("panel-comments").click();
  await page.getByTestId("comments-panel").getByRole("tab", { name: "resolved" }).click();
  await expect(page.getByTestId("comment-thread")).toContainText("Yes, after 15 minutes.");
});
