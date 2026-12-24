import { expect, test } from "@playwright/test";
import { addMember, api, apiStatus, newUser, openBoard, seedBoard, signIn } from "./fixtures";

// Workflow 15: a viewer can open a board but can't edit it, in the UI or through the API.
test("viewer permissions prevent editing", async ({ page, context, baseURL, request, browser }) => {
  const ownerCtx = await browser.newContext();
  const ownerToken = await signIn(ownerCtx, baseURL!, newUser("Owner"));
  const seed = await seedBoard(request, ownerToken, "Read me");
  await api(request, ownerToken, "PUT", `/boards/${seed.boardId}/document`, {
    document: { version: 1, nodes: [{ id: "svc", type: "service", position: { x: 0, y: 0 }, data: { name: "Search", description: "", technology: "", owner: "", responsibilities: [] } }], edges: [] },
  });

  const viewer = newUser("Viewer");
  const viewerToken = await signIn(context, baseURL!, viewer);
  await addMember(request, ownerToken, seed.workspaceId, viewerToken, viewer.email, "VIEWER");

  await openBoard(page, seed.boardUrl);
  await expect(page.getByText("View only")).toBeVisible();
  await expect(page.getByTestId("add-service")).toHaveCount(0);
  await expect(page.locator(".react-flow__node")).toHaveCount(1);

  // Keyboard shortcuts and deletion do nothing.
  await page.locator(".react-flow__pane").hover({ position: { x: 200, y: 200 } });
  await page.keyboard.press("s");
  await page.locator(".react-flow__node").first().click();
  await page.keyboard.press("Delete");
  await expect(page.locator(".react-flow__node")).toHaveCount(1);
  await expect(page.getByTestId("inspector").getByLabel("Name")).toHaveAttribute("readonly", "");

  // Viewers may still comment.
  await page.getByRole("button", { name: "Comment on this node" }).click();
  await page.getByTestId("comments-panel").getByLabel("Comment on this node…").fill("Looks right to me");
  await page.getByTestId("comments-panel").getByRole("button", { name: "Comment", exact: true }).click();
  await expect(page.getByTestId("comment-thread")).toContainText("Looks right to me");

  // The API enforces the same rules, whatever the UI shows.
  const doc = { document: { version: 1, nodes: [], edges: [] } };
  expect(await apiStatus(request, viewerToken, "PUT", `/boards/${seed.boardId}/document`, doc)).toBe(403);
  expect(await apiStatus(request, viewerToken, "POST", `/boards/${seed.boardId}/snapshots`, { name: "x", document: doc.document })).toBe(403);
  expect(await apiStatus(request, viewerToken, "POST", `/workspaces/${seed.workspaceId}/boards`, { name: "Mine" })).toBe(403);
  await ownerCtx.close();
});

// Workflow 16: someone from another workspace can't open a private board, even with its URL.
test("a user from another workspace cannot access a private board", async ({ page, context, baseURL, request, browser }) => {
  const ownerCtx = await browser.newContext();
  const ownerToken = await signIn(ownerCtx, baseURL!, newUser("Owner"));
  const seed = await seedBoard(request, ownerToken, "Secret roadmap", "PRIVATE");

  const outsiderToken = await signIn(context, baseURL!, newUser("Outsider"));
  await seedBoard(request, outsiderToken, "My own board");

  await page.goto(seed.boardUrl);
  await expect(page.getByTestId("board-unavailable")).toBeVisible();
  await expect(page.getByText("Secret roadmap")).toHaveCount(0);

  expect(await apiStatus(request, outsiderToken, "GET", `/boards/${seed.boardId}`)).toBe(404);
  expect(await apiStatus(request, outsiderToken, "GET", `/boards/${seed.boardId}/comments`)).toBe(404);
  expect(await apiStatus(request, outsiderToken, "GET", `/workspaces/${seed.workspaceId}/boards`)).toBe(404);
  expect(await apiStatus(request, outsiderToken, "POST", `/boards/${seed.boardId}/liveblocks-auth`)).toBe(404);

  // A workspace member who wasn't added to the private board can't open it either.
  const member = newUser("Member");
  const memberCtx = await browser.newContext();
  const memberToken = await signIn(memberCtx, baseURL!, member);
  await addMember(request, ownerToken, seed.workspaceId, memberToken, member.email, "EDITOR");
  expect(await apiStatus(request, memberToken, "GET", `/boards/${seed.boardId}`)).toBe(404);
  const boards = await api<{ id: string }[]>(request, memberToken, "GET", `/workspaces/${seed.workspaceId}/boards`);
  expect(boards.map((b) => b.id)).not.toContain(seed.boardId);
  await ownerCtx.close();
  await memberCtx.close();
});
