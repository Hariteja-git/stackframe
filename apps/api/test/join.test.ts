import request from "supertest";
import { as, createTestApp, resetDatabase, type TestContext } from "./helpers.js";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestApp();
});
beforeEach(async () => {
  await resetDatabase(ctx.prisma);
});
afterAll(async () => {
  await ctx.close();
});

const tokenOf = (url: string) => url.split("/join/")[1]!;

async function setup() {
  const owner = as(ctx.app, "Owner");
  const ws = (await owner.post("/workspaces", { name: "Platform", type: "TEAM" })).body as { id: string };
  const link = await owner.put(`/workspaces/${ws.id}/join-link`, { enabled: true });
  expect(link.status).toBe(200);
  return { owner, ws, token: tokenOf(link.body.url) };
}

describe("join links and the waiting room", () => {
  it("holding the link only puts you in the waiting room; an admin admits you", async () => {
    const { owner, ws, token } = await setup();
    const guest = as(ctx.app, "Guest");

    const preview = await request(ctx.app.getHttpServer()).get(`/join/${token}`);
    expect(preview.body).toEqual({ workspaceName: "Platform" });

    const asked = await guest.post(`/join/${token}`, {});
    expect(asked.status).toBe(201);
    expect(asked.body).toMatchObject({ status: "PENDING", workspaceId: null });
    // Still no access while waiting.
    expect((await guest.get(`/workspaces/${ws.id}`)).status).toBe(404);

    const pending = await owner.get(`/workspaces/${ws.id}/join-requests`);
    expect(pending.body).toHaveLength(1);
    expect(pending.body[0].user.name).toBe("Guest");
    const notes = await owner.get("/notifications");
    expect(notes.body.items ?? notes.body).toEqual(expect.arrayContaining([expect.objectContaining({ type: "join_requested" })]));

    expect((await owner.post(`/workspaces/${ws.id}/join-requests/${asked.body.id}/admit`, { role: "EDITOR" })).status).toBe(204);
    const status = await guest.get(`/join-requests/${asked.body.id}`);
    expect(status.body).toMatchObject({ status: "ADMITTED", workspaceId: ws.id });
    expect((await guest.get(`/workspaces/${ws.id}`)).body.role).toBe("EDITOR");
  });

  it("a denied person can ask again, and a request can't be answered twice", async () => {
    const { owner, ws, token } = await setup();
    const guest = as(ctx.app, "Guest");
    const asked = await guest.post(`/join/${token}`, {});
    expect((await owner.post(`/workspaces/${ws.id}/join-requests/${asked.body.id}/deny`)).status).toBe(204);
    expect((await guest.get(`/join-requests/${asked.body.id}`)).body.status).toBe("DENIED");
    expect((await owner.post(`/workspaces/${ws.id}/join-requests/${asked.body.id}/admit`, { role: "VIEWER" })).status).toBe(409);

    const again = await guest.post(`/join/${token}`, {});
    expect(again.body.status).toBe("PENDING");
  });

  it("only owners and admins manage the link and the waiting room", async () => {
    const { owner, ws, token } = await setup();
    const editor = as(ctx.app, "Editor");
    const asked = await editor.post(`/join/${token}`, {});
    await owner.post(`/workspaces/${ws.id}/join-requests/${asked.body.id}/admit`, { role: "EDITOR" });

    expect((await editor.get(`/workspaces/${ws.id}/join-link`)).status).toBe(403);
    expect((await editor.put(`/workspaces/${ws.id}/join-link`, { enabled: true })).status).toBe(403);
    expect((await editor.get(`/workspaces/${ws.id}/join-requests`)).status).toBe(403);

    // Outsiders can't see anyone's request.
    const guest = as(ctx.app, "Guest");
    const guestAsk = await guest.post(`/join/${token}`, {});
    expect((await as(ctx.app, "Stranger").get(`/join-requests/${guestAsk.body.id}`)).status).toBe(404);
    expect((await editor.post(`/workspaces/${ws.id}/join-requests/${guestAsk.body.id}/admit`, { role: "EDITOR" })).status).toBe(403);
    // Admins can't create owners from the waiting room.
    expect((await owner.post(`/workspaces/${ws.id}/join-requests/${guestAsk.body.id}/admit`, { role: "OWNER" })).status).toBe(422);
  });

  it("turning the link off kills it, and turning it on issues a new one", async () => {
    const { owner, ws, token } = await setup();
    expect((await owner.put(`/workspaces/${ws.id}/join-link`, { enabled: false })).body).toEqual({ url: null });
    expect((await request(ctx.app.getHttpServer()).get(`/join/${token}`)).status).toBe(404);
    expect((await as(ctx.app, "Guest").post(`/join/${token}`, {})).status).toBe(404);

    const again = await owner.put(`/workspaces/${ws.id}/join-link`, { enabled: true });
    expect(tokenOf(again.body.url)).not.toBe(token);
  });

  it("a link that points at a private board opens that board for the person admitted", async () => {
    const { owner, ws, token } = await setup();
    const board = (await owner.post(`/workspaces/${ws.id}/boards`, { name: "Secret", visibility: "PRIVATE" })).body as { id: string };
    const other = (await owner.post(`/workspaces/${ws.id}/boards`, { name: "Other secret", visibility: "PRIVATE" })).body as { id: string };
    const guest = as(ctx.app, "Guest");

    const asked = await guest.post(`/join/${token}`, { boardId: board.id });
    expect((await owner.get(`/workspaces/${ws.id}/join-requests`)).body[0].boardName).toBe("Secret");
    await owner.post(`/workspaces/${ws.id}/join-requests/${asked.body.id}/admit`, { role: "VIEWER" });

    expect((await guest.get(`/join-requests/${asked.body.id}`)).body).toMatchObject({ boardId: board.id });
    expect((await guest.get(`/boards/${board.id}`)).status).toBe(200);
    expect((await guest.get(`/boards/${other.id}`)).status).toBe(404);
  });

  it("ignores a board id from another workspace", async () => {
    const { token } = await setup();
    const stranger = as(ctx.app, "Stranger");
    const elsewhere = (await stranger.post("/workspaces", { name: "Elsewhere", type: "TEAM" })).body as { id: string };
    const foreign = (await stranger.post(`/workspaces/${elsewhere.id}/boards`, { name: "Foreign", visibility: "WORKSPACE" })).body as { id: string };
    const guest = as(ctx.app, "Guest");
    const asked = await guest.post(`/join/${token}`, { boardId: foreign.id });
    expect(asked.status).toBe(201);
    const row = await ctx.prisma.client.joinRequest.findUnique({ where: { id: asked.body.id } });
    expect(row?.boardId).toBeNull();
  });
});
