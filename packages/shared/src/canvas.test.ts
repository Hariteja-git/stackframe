import { describe, expect, it } from "vitest";
import { boardDocumentSchema, diffDocuments, nodeTitle, normalizeDocument, type BoardDocument } from "./canvas.js";
import { toMermaid, escapeMermaid } from "./mermaid.js";
import { createInvitationSchema, createWorkspaceSchema, extractMentions } from "./schemas.js";

const doc: BoardDocument = {
  version: 1,
  nodes: [
    { id: "svc", type: "service", position: { x: 0, y: 0 }, data: { name: "Orders", description: "", technology: "NestJS", owner: "", responsibilities: [] } },
    { id: "db", type: "database", position: { x: 300, y: 0 }, data: { name: "orders_db", engine: "PostgreSQL", tables: ["orders"], relationships: "" } },
    { id: "note", type: "note", position: { x: 0, y: 300 }, data: { body: "Remember **idempotency**", references: [] } },
  ],
  edges: [{ id: "e1", source: "svc", target: "db", type: "relation", data: { relation: "writes", label: "" } }],
};

describe("board document schema", () => {
  it("accepts a valid document", () => {
    expect(boardDocumentSchema.safeParse(doc).success).toBe(true);
  });

  it("rejects node data that does not match the node type", () => {
    const bad = { ...doc, nodes: [{ ...doc.nodes[0]!, data: { name: 42 } }], edges: [] };
    const result = boardDocumentSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });

  it("rejects unknown node types", () => {
    const bad = { ...doc, nodes: [{ ...doc.nodes[0]!, type: "script" }], edges: [] };
    expect(boardDocumentSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects edges to missing nodes and duplicate ids", () => {
    expect(boardDocumentSchema.safeParse({ ...doc, edges: [{ ...doc.edges[0]!, target: "nope" }] }).success).toBe(false);
    expect(boardDocumentSchema.safeParse({ ...doc, nodes: [doc.nodes[0], doc.nodes[0]], edges: [] }).success).toBe(false);
  });

  it("normalizes away client-only fields and dangling edges", () => {
    const normalized = normalizeDocument({
      nodes: doc.nodes.map((n) => ({ ...n, selected: true, measured: { width: 1, height: 1 }, dragging: false })),
      edges: [...doc.edges, { id: "e2", source: "svc", target: "gone", data: { relation: "calls", label: "" } }],
    });
    expect(normalized.nodes[0]).not.toHaveProperty("selected");
    expect(normalized.nodes[0]).not.toHaveProperty("measured");
    expect(normalized.edges).toHaveLength(1);
  });
});

describe("document diff", () => {
  it("reports added, removed and changed nodes", () => {
    const next: BoardDocument = {
      ...doc,
      nodes: [
        { ...doc.nodes[0]!, data: { ...doc.nodes[0]!.data, name: "Orders v2" } },
        doc.nodes[1]!,
        { id: "q", type: "queue", position: { x: 0, y: 0 }, data: { name: "events", broker: "", producer: "", consumer: "" } },
      ],
      edges: [],
    };
    const diff = diffDocuments(doc, next);
    expect(diff.addedNodes).toEqual(["q"]);
    expect(diff.removedNodes).toEqual(["note"]);
    expect(diff.changedNodes).toEqual(["svc"]);
    expect(diff.removedEdges).toBe(1);
  });
});

describe("node titles", () => {
  it("derives readable titles", () => {
    expect(nodeTitle("api", { method: "POST", path: "/orders" })).toBe("POST /orders");
    expect(nodeTitle("note", { body: "\n## Caching plan\nmore" })).toBe("Caching plan");
    expect(nodeTitle("service", { name: "" })).toBe("Service");
  });
});

describe("mermaid export", () => {
  it("emits shapes and typed arrows, skipping notes", () => {
    const { source, skippedNodes } = toMermaid(doc);
    expect(source).toContain("flowchart LR");
    expect(source).toContain('svc["Orders"]');
    expect(source).toContain('db[("orders_db")]');
    expect(source).toContain('svc ==>|"writes to"| db');
    expect(skippedNodes).toBe(1);
  });

  it("escapes characters that would break the diagram", () => {
    expect(escapeMermaid('say "hi" <b>|x')).toBe("say #quot;hi#quot; #lt;b#gt;#124;x");
  });

  it("produces valid identifiers from arbitrary ids", () => {
    const { source } = toMermaid({
      version: 1,
      nodes: [{ id: "1-a", type: "service", position: { x: 0, y: 0 }, data: { name: "A", description: "", technology: "", owner: "", responsibilities: [] } }],
      edges: [],
    });
    expect(source).toContain('n_1_a["A"]');
  });
});

describe("input schemas", () => {
  it("trims and validates workspace names", () => {
    expect(createWorkspaceSchema.parse({ name: "  Platform  ", type: "TEAM" }).name).toBe("Platform");
    expect(createWorkspaceSchema.safeParse({ name: "   ", type: "TEAM" }).success).toBe(false);
    expect(createWorkspaceSchema.safeParse({ name: "x", type: "GALAXY" }).success).toBe(false);
  });

  it("never allows inviting someone as owner", () => {
    expect(createInvitationSchema.safeParse({ email: "a@b.co", role: "OWNER" }).success).toBe(false);
    expect(createInvitationSchema.parse({ email: "A@B.co", role: "EDITOR" }).email).toBe("a@b.co");
  });

  it("extracts unique mentions", () => {
    expect(extractMentions("hi @[Ada](user_1) and @[Ada](user_1) @[Linus](u2)")).toEqual(["user_1", "u2"]);
  });
});
