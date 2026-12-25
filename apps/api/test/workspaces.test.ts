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

async function createWorkspace(user: ReturnType<typeof as>, name = "Platform") {
  const res = await user.post("/workspaces", { name, type: "TEAM" });
  expect(res.status).toBe(201);
  return res.body as { id: string; name: string; role: string };
}

describe("authentication boundaries", () => {
  it("rejects requests without a token", async () => {
    const res = await request(ctx.app.getHttpServer()).get("/me");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("unauthorized");
  });

  it("rejects forged tokens", async () => {
    const res = await request(ctx.app.getHttpServer()).get("/me").set("Authorization", "Bearer dev.eyJzdWIiOiJ4In0.forged");
    expect(res.status).toBe(401);
  });

  it("creates a profile on first authenticated request", async () => {
    const ada = as(ctx.app, "Ada");
    const res = await ada.get("/me");
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ name: "Ada", email: "ada@example.test" });
    expect(res.body.workspaces).toEqual([]);
  });

  it("keeps the health endpoint public", async () => {
    const res = await request(ctx.app.getHttpServer()).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });
});

describe("workspaces", () => {
  it("creates a workspace with the creator as owner", async () => {
    const ada = as(ctx.app, "Ada");
    const ws = await createWorkspace(ada);
    expect(ws.role).toBe("OWNER");
    const me = await ada.get("/me");
    expect(me.body.workspaces).toHaveLength(1);
    const activity = await ada.get(`/workspaces/${ws.id}/activity`);
    expect(activity.body[0].type).toBe("workspace.created");
  });

  it("validates input with structured errors", async () => {
    const ada = as(ctx.app, "Ada");
    const res = await ada.post("/workspaces", { name: "  ", type: "SPACESHIP" });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("validation_failed");
    expect(res.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual(["name", "type"]);
  });

  it("hides workspaces from non-members", async () => {
    const ada = as(ctx.app, "Ada");
    const eve = as(ctx.app, "Eve");
    const ws = await createWorkspace(ada);
    expect((await eve.get(`/workspaces/${ws.id}`)).status).toBe(404);
    expect((await eve.get(`/workspaces/${ws.id}/members`)).status).toBe(404);
    expect((await eve.patch(`/workspaces/${ws.id}`, { name: "Mine now" })).status).toBe(404);
  });

  it("renames, and requires the exact name to delete", async () => {
    const ada = as(ctx.app, "Ada");
    const ws = await createWorkspace(ada);
    const renamed = await ada.patch(`/workspaces/${ws.id}`, { name: "Core platform" });
    expect(renamed.body.name).toBe("Core platform");
    expect((await ada.delete(`/workspaces/${ws.id}`, { confirmName: "Platform" })).status).toBe(400);
    expect((await ada.delete(`/workspaces/${ws.id}`, { confirmName: "Core platform" })).status).toBe(204);
    expect((await ada.get(`/workspaces/${ws.id}`)).status).toBe(404);
  });
});

describe("invitations and membership", () => {
  it("invites, accepts once, and lists the new member", async () => {
    const ada = as(ctx.app, "Ada");
    const bob = as(ctx.app, "Bob");
    const ws = await createWorkspace(ada);

    const invite = await ada.post(`/workspaces/${ws.id}/invitations`, { email: bob.email, role: "EDITOR" });
    expect(invite.status).toBe(201);
    const token = (invite.body.url as string).split("/invite/")[1]!;
    expect(token.length).toBeGreaterThan(40);

    // The token itself is never stored.
    const stored = await ctx.prisma.client.invitation.findFirstOrThrow();
    expect(stored.tokenHash).not.toBe(token);

    const preview = await request(ctx.app.getHttpServer()).get(`/invitations/${token}`);
    expect(preview.body).toMatchObject({ workspaceName: "Platform", role: "EDITOR", expired: false });

    const accepted = await bob.post("/invitations/accept", { token });
    expect(accepted.status).toBe(201);
    expect(accepted.body.workspaceId).toBe(ws.id);

    const members = await ada.get(`/workspaces/${ws.id}/members`);
    expect(members.body.map((m: { role: string }) => m.role)).toEqual(["OWNER", "EDITOR"]);

    const notifications = await ada.get("/notifications");
    expect(notifications.body.unread).toBe(1);
    expect(notifications.body.items[0].type).toBe("invitation_accepted");
  });

  it("refuses invitations sent to someone else", async () => {
    const ada = as(ctx.app, "Ada");
    const eve = as(ctx.app, "Eve");
    const ws = await createWorkspace(ada);
    const invite = await ada.post(`/workspaces/${ws.id}/invitations`, { email: "bob@example.test", role: "VIEWER" });
    const token = (invite.body.url as string).split("/invite/")[1]!;
    const res = await eve.post("/invitations/accept", { token });
    expect(res.status).toBe(403);
    expect((await eve.get(`/workspaces/${ws.id}`)).status).toBe(404);
  });

  it("revoked invitations stop working", async () => {
    const ada = as(ctx.app, "Ada");
    const bob = as(ctx.app, "Bob");
    const ws = await createWorkspace(ada);
    const invite = await ada.post(`/workspaces/${ws.id}/invitations`, { email: bob.email, role: "VIEWER" });
    const token = (invite.body.url as string).split("/invite/")[1]!;
    expect((await ada.delete(`/workspaces/${ws.id}/invitations/${invite.body.id}`)).status).toBe(204);
    expect((await bob.post("/invitations/accept", { token })).status).toBe(404);
  });

  it("only lets admins and owners invite", async () => {
    const ada = as(ctx.app, "Ada");
    const bob = as(ctx.app, "Bob");
    const ws = await createWorkspace(ada);
    const invite = await ada.post(`/workspaces/${ws.id}/invitations`, { email: bob.email, role: "EDITOR" });
    await bob.post("/invitations/accept", { token: (invite.body.url as string).split("/invite/")[1] });
    const res = await bob.post(`/workspaces/${ws.id}/invitations`, { email: "carol@example.test", role: "VIEWER" });
    expect(res.status).toBe(403);
  });

  it("changes roles with ownership safeguards and removes members", async () => {
    const ada = as(ctx.app, "Ada");
    const bob = as(ctx.app, "Bob");
    const ws = await createWorkspace(ada);
    const invite = await ada.post(`/workspaces/${ws.id}/invitations`, { email: bob.email, role: "ADMIN" });
    await bob.post("/invitations/accept", { token: (invite.body.url as string).split("/invite/")[1] });
    const members = await ada.get(`/workspaces/${ws.id}/members`);
    const adaId = members.body[0].userId as string;
    const bobId = members.body[1].userId as string;

    // Admins cannot demote owners or promote to owner.
    expect((await bob.patch(`/workspaces/${ws.id}/members/${adaId}`, { role: "VIEWER" })).status).toBe(403);
    expect((await bob.patch(`/workspaces/${ws.id}/members/${bobId}`, { role: "OWNER" })).status).toBe(403);
    // The last owner cannot step down.
    expect((await ada.patch(`/workspaces/${ws.id}/members/${adaId}`, { role: "ADMIN" })).status).toBe(409);
    // Owners leave only after transferring ownership.
    expect((await ada.delete(`/workspaces/${ws.id}/members/${adaId}`)).status).toBe(409);

    const changed = await ada.patch(`/workspaces/${ws.id}/members/${bobId}`, { role: "VIEWER" });
    expect(changed.body.find((m: { userId: string }) => m.userId === bobId).role).toBe("VIEWER");

    expect((await ada.delete(`/workspaces/${ws.id}/members/${bobId}`)).status).toBe(204);
    expect((await bob.get(`/workspaces/${ws.id}`)).status).toBe(404);
  });
});

describe("presence", () => {
  async function addMember(owner: ReturnType<typeof as>, member: ReturnType<typeof as>, workspaceId: string) {
    const invite = await owner.post(`/workspaces/${workspaceId}/invitations`, { email: member.email, role: "EDITOR" });
    const token = (invite.body.url as string).split("/invite/")[1]!;
    expect((await member.post("/invitations/accept", { token })).status).toBe(201);
  }
  const presenceOf = async (viewer: ReturnType<typeof as>, workspaceId: string, name: string) => {
    const members = (await viewer.get(`/workspaces/${workspaceId}/members`)).body as {
      user: { name: string };
      online: boolean;
      lastActiveAt: string | null;
    }[];
    return members.find((m) => m.user.name === name)!;
  };

  it("shows members online while they send heartbeats and offline once they sign out", async () => {
    const ada = as(ctx.app, "Ada");
    const bob = as(ctx.app, "Bob");
    const ws = await createWorkspace(ada);
    await addMember(ada, bob, ws.id);

    // Membership alone is not presence.
    expect(await presenceOf(ada, ws.id, "Bob")).toMatchObject({ online: false, lastActiveAt: null });
    expect((await ada.get("/me")).body.workspaces[0]).toMatchObject({ memberCount: 2, onlineCount: 0 });

    expect((await bob.post("/me/presence")).status).toBe(204);
    expect((await presenceOf(ada, ws.id, "Bob")).online).toBe(true);
    expect((await ada.get("/me")).body.workspaces[0]).toMatchObject({ memberCount: 2, onlineCount: 1 });

    expect((await bob.delete("/me/presence")).status).toBe(204);
    const after = await presenceOf(ada, ws.id, "Bob");
    expect(after.online).toBe(false);
    expect(after.lastActiveAt).not.toBeNull();
    expect((await ada.get("/me")).body.workspaces[0]).toMatchObject({ memberCount: 2, onlineCount: 0 });
  });

  it("lets presence lapse when heartbeats stop", async () => {
    const ada = as(ctx.app, "Ada");
    const bob = as(ctx.app, "Bob");
    const ws = await createWorkspace(ada);
    await addMember(ada, bob, ws.id);
    await bob.post("/me/presence");
    // A closed tab sends nothing; simulate the window having passed.
    await ctx.prisma.client.userProfile.updateMany({ where: { name: "Bob" }, data: { onlineUntil: new Date(Date.now() - 1000) } });
    expect((await presenceOf(ada, ws.id, "Bob")).online).toBe(false);
  });

  it("requires a session to report presence", async () => {
    expect((await request(ctx.app.getHttpServer()).post("/me/presence")).status).toBe(401);
  });
});
