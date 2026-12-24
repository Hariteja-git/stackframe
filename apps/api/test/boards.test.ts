import request from "supertest";
import { as, createTestApp, resetDatabase, sampleDocument, type TestContext } from "./helpers.js";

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

/** Owner Ada, editor Bob, viewer Vic in one workspace; Eve in her own workspace. */
async function team() {
  const ada = as(ctx.app, "Ada");
  const bob = as(ctx.app, "Bob");
  const vic = as(ctx.app, "Vic");
  const eve = as(ctx.app, "Eve");
  const ws = (await ada.post("/workspaces", { name: "Platform", type: "TEAM" })).body;
  await eve.post("/workspaces", { name: "Elsewhere", type: "PERSONAL" });
  for (const [user, role] of [
    [bob, "EDITOR"],
    [vic, "VIEWER"],
  ] as const) {
    const invite = await ada.post(`/workspaces/${ws.id}/invitations`, { email: user.email, role });
    await user.post("/invitations/accept", { token: (invite.body.url as string).split("/invite/")[1] });
  }
  const members = (await ada.get(`/workspaces/${ws.id}/members`)).body as { userId: string; user: { name: string } }[];
  const idOf = (name: string) => members.find((m) => m.user.name === name)!.userId;
  return { ada, bob, vic, eve, ws, idOf };
}

describe("boards", () => {
  it("creates, lists and reopens a board with its saved document", async () => {
    const { bob, vic, ws } = await team();
    const created = await bob.post(`/workspaces/${ws.id}/boards`, { name: "Checkout architecture" });
    expect(created.status).toBe(201);
    expect(created.body.role).toBe("EDITOR");

    const saved = await bob.put(`/boards/${created.body.id}/document`, { document: sampleDocument });
    expect(saved.status).toBe(200);
    expect(saved.body.revision).toBe(1);

    const reopened = await vic.get(`/boards/${created.body.id}`);
    expect(reopened.status).toBe(200);
    expect(reopened.body.role).toBe("VIEWER");
    expect(reopened.body.document.nodes).toHaveLength(2);
    expect(reopened.body.document.edges[0].data.relation).toBe("writes");
    expect(reopened.body.realtime).toBe(false);

    const list = await vic.get(`/workspaces/${ws.id}/boards`);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].nodeCount).toBe(2);
  });

  it("rejects malformed documents", async () => {
    const { bob, ws } = await team();
    const board = (await bob.post(`/workspaces/${ws.id}/boards`, { name: "B" })).body;
    const bad = { ...sampleDocument, nodes: [{ ...sampleDocument.nodes[0], type: "virus" }] };
    expect((await bob.put(`/boards/${board.id}/document`, { document: bad })).status).toBe(422);
    const dangling = { ...sampleDocument, nodes: [sampleDocument.nodes[0]] };
    expect((await bob.put(`/boards/${board.id}/document`, { document: dangling })).status).toBe(422);
  });

  it("prevents viewers from editing, snapshotting or creating boards", async () => {
    const { bob, vic, ws } = await team();
    const board = (await bob.post(`/workspaces/${ws.id}/boards`, { name: "B" })).body;
    expect((await vic.put(`/boards/${board.id}/document`, { document: sampleDocument })).status).toBe(403);
    expect((await vic.post(`/boards/${board.id}/snapshots`, { name: "v1", document: sampleDocument })).status).toBe(403);
    expect((await vic.patch(`/boards/${board.id}`, { name: "Renamed" })).status).toBe(403);
    expect((await vic.post(`/workspaces/${ws.id}/boards`, { name: "Mine" })).status).toBe(403);
    expect((await vic.post(`/boards/${board.id}/decisions`, { title: "Use Kafka" })).status).toBe(403);
  });

  it("isolates boards from users in other workspaces", async () => {
    const { bob, eve, ws } = await team();
    const board = (await bob.post(`/workspaces/${ws.id}/boards`, { name: "Secret" })).body;
    for (const res of [
      await eve.get(`/boards/${board.id}`),
      await eve.put(`/boards/${board.id}/document`, { document: sampleDocument }),
      await eve.get(`/boards/${board.id}/comments`),
      await eve.post(`/boards/${board.id}/comments`, { body: "hi" }),
      await eve.get(`/boards/${board.id}/snapshots`),
      await eve.get(`/workspaces/${ws.id}/boards`),
      await eve.post(`/boards/${board.id}/liveblocks-auth`),
    ]) {
      expect(res.status).toBe(404);
    }
  });

  it("keeps private boards to their creator and invited members", async () => {
    const { ada, bob, vic, ws, idOf } = await team();
    const board = (await bob.post(`/workspaces/${ws.id}/boards`, { name: "Draft", visibility: "PRIVATE" })).body;
    expect((await vic.get(`/boards/${board.id}`)).status).toBe(404);
    expect((await vic.get(`/workspaces/${ws.id}/boards`)).body).toHaveLength(0);
    // Owners can always see everything in their workspace.
    expect((await ada.get(`/boards/${board.id}`)).status).toBe(200);

    const granted = await bob.put(`/boards/${board.id}/permissions`, { userId: idOf("Vic"), role: "VIEWER" });
    expect(granted.status).toBe(200);
    expect((await vic.get(`/boards/${board.id}`)).body.role).toBe("VIEWER");

    await bob.put(`/boards/${board.id}/permissions`, { userId: idOf("Vic"), role: null });
    expect((await vic.get(`/boards/${board.id}`)).status).toBe(404);
  });

  it("serves read-only share links only while sharing is on", async () => {
    const { bob, ws } = await team();
    const board = (await bob.post(`/workspaces/${ws.id}/boards`, { name: "Public diagram" })).body;
    await bob.put(`/boards/${board.id}/document`, { document: sampleDocument });
    const on = await bob.put(`/boards/${board.id}/share`, { enabled: true });
    const token = (on.body.shareUrl as string).split("/share/")[1]!;
    expect(token.length).toBeGreaterThanOrEqual(32);

    const anon = request(ctx.app.getHttpServer());
    const shared = await anon.get(`/share/${token}`);
    expect(shared.status).toBe(200);
    expect(shared.body.document.nodes).toHaveLength(2);
    expect(shared.body).not.toHaveProperty("id");

    await bob.put(`/boards/${board.id}/share`, { enabled: false });
    expect((await anon.get(`/share/${token}`)).status).toBe(404);
  });

  it("explains that realtime is unavailable without Liveblocks credentials", async () => {
    const { bob, ws } = await team();
    const board = (await bob.post(`/workspaces/${ws.id}/boards`, { name: "B" })).body;
    const res = await bob.post(`/boards/${board.id}/liveblocks-auth`);
    expect(res.status).toBe(400);
  });
});

describe("snapshots", () => {
  it("saves, compares and restores snapshots with an automatic safety copy", async () => {
    const { bob, vic, ws } = await team();
    const board = (await bob.post(`/workspaces/${ws.id}/boards`, { name: "B" })).body;
    await bob.put(`/boards/${board.id}/document`, { document: sampleDocument });
    const v1 = await bob.post(`/boards/${board.id}/snapshots`, { name: "Initial design", document: sampleDocument });
    expect(v1.status).toBe(201);
    expect(v1.body).toMatchObject({ name: "Initial design", nodeCount: 2, edgeCount: 1 });

    const changed = {
      ...sampleDocument,
      nodes: [
        ...sampleDocument.nodes,
        { id: "q", type: "queue", position: { x: 0, y: 200 }, data: { name: "events", broker: "Kafka", producer: "", consumer: "" } },
      ],
    };
    await bob.put(`/boards/${board.id}/document`, { document: changed });

    const detail = await vic.get(`/boards/${board.id}/snapshots/${v1.body.id}`);
    expect(detail.body.diffFromCurrent.removedNodes).toEqual(["q"]);

    expect((await vic.post(`/boards/${board.id}/snapshots/${v1.body.id}/restore`)).status).toBe(403);

    const restored = await bob.post(`/boards/${board.id}/snapshots/${v1.body.id}/restore`);
    expect(restored.status).toBe(201);
    expect(restored.body.document.nodes).toHaveLength(2);

    const list = (await bob.get(`/boards/${board.id}/snapshots`)).body as { name: string; nodeCount: number }[];
    expect(list.map((s) => s.name)).toEqual(["Before restoring “Initial design”", "Initial design"]);
    expect(list[0]!.nodeCount).toBe(3);

    const activity = (await bob.get(`/workspaces/${ws.id}/activity`)).body as { type: string }[];
    expect(activity[0]!.type).toBe("snapshot.restored");
  });

  it("does not restore snapshots across boards", async () => {
    const { bob, ws } = await team();
    const a = (await bob.post(`/workspaces/${ws.id}/boards`, { name: "A" })).body;
    const b = (await bob.post(`/workspaces/${ws.id}/boards`, { name: "B" })).body;
    const snap = (await bob.post(`/boards/${a.id}/snapshots`, { name: "A1", document: sampleDocument })).body;
    expect((await bob.post(`/boards/${b.id}/snapshots/${snap.id}/restore`)).status).toBe(404);
  });
});

describe("comments", () => {
  it("lets members comment on nodes, reply, mention and resolve", async () => {
    const { bob, vic, ws, idOf } = await team();
    const board = (await bob.post(`/workspaces/${ws.id}/boards`, { name: "B" })).body;
    const thread = await vic.post(`/boards/${board.id}/comments`, {
      body: `Should @[Bob](${idOf("Bob")}) shard this?`,
      nodeId: "db",
    });
    expect(thread.status).toBe(201);
    expect(thread.body.nodeId).toBe("db");

    const bobNotes = (await bob.get("/notifications")).body;
    expect(bobNotes.items[0]).toMatchObject({ type: "mention", read: false });

    const reply = await bob.post(`/comments/${thread.body.id}/replies`, { body: "Not yet — read replicas first." });
    expect(reply.body.replies).toHaveLength(1);
    expect((await vic.get("/notifications")).body.items[0].type).toBe("comment_reply");

    const resolved = await bob.patch(`/comments/${thread.body.id}`, { resolved: true });
    expect(resolved.body.resolved).toBe(true);

    const list = (await vic.get(`/boards/${board.id}/comments`)).body;
    expect(list).toHaveLength(1);
    expect(list[0].replies[0].author.name).toBe("Bob");
  });

  it("does not notify mentioned users who cannot see the board", async () => {
    const { bob, eve, ws } = await team();
    const eveId = (await eve.get("/me")).body.user.id;
    const board = (await bob.post(`/workspaces/${ws.id}/boards`, { name: "B" })).body;
    await bob.post(`/boards/${board.id}/comments`, { body: `hey @[Eve](${eveId})` });
    expect((await eve.get("/notifications")).body.unread).toBe(0);
  });

  it("only lets authors and editors resolve or delete", async () => {
    const { bob, vic, ws } = await team();
    const board = (await bob.post(`/workspaces/${ws.id}/boards`, { name: "B" })).body;
    const thread = (await bob.post(`/boards/${board.id}/comments`, { body: "Editor note" })).body;
    expect((await vic.patch(`/comments/${thread.id}`, { resolved: true })).status).toBe(403);
    expect((await vic.delete(`/comments/${thread.id}`)).status).toBe(403);
    expect((await bob.delete(`/comments/${thread.id}`)).status).toBe(204);
  });
});

describe("technical decisions", () => {
  it("records decisions, contributors and linked nodes", async () => {
    const { ada, bob, ws } = await team();
    const board = (await bob.post(`/workspaces/${ws.id}/boards`, { name: "B" })).body;
    const created = await bob.post(`/boards/${board.id}/decisions`, {
      title: "Event bus",
      question: "How do services exchange order events?",
      alternatives: ["Kafka", "RabbitMQ"],
      linkedNodeIds: ["svc"],
    });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe("PROPOSED");

    const updated = await ada.patch(`/decisions/${created.body.id}`, {
      status: "ACCEPTED",
      decision: "Kafka",
      reasoning: "Replay and retention.",
    });
    expect(updated.body.status).toBe("ACCEPTED");
    expect(updated.body.decidedAt).not.toBeNull();
    // Partial updates leave untouched fields alone.
    expect(updated.body.alternatives).toEqual(["Kafka", "RabbitMQ"]);
    expect(updated.body.contributors.map((c: { name: string }) => c.name).sort()).toEqual(["Ada", "Bob"]);
  });
});
