import { z } from "zod";

/**
 * The canvas document model. Nodes and edges are React Flow compatible
 * (`id`, `type`, `position`, `data`, ...) so the same shape is used by
 * Liveblocks Storage, PostgreSQL checkpoints/snapshots and exports.
 */

export const NODE_KINDS = [
  "service",
  "database",
  "api",
  "queue",
  "external",
  "client",
  "decision",
  "note",
] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

export const RELATIONS = ["calls", "reads", "writes", "publishes", "consumes", "depends"] as const;
export type Relation = (typeof RELATIONS)[number];

export const RELATION_LABELS: Record<Relation, string> = {
  calls: "Calls",
  reads: "Reads from",
  writes: "Writes to",
  publishes: "Publishes to",
  consumes: "Consumes from",
  depends: "Depends on",
};

export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

const shortText = z.string().max(200);
const longText = z.string().max(10_000);
const list = z.array(z.string().max(300)).max(100);

export const serviceDataSchema = z.object({
  name: shortText,
  description: longText.default(""),
  technology: shortText.default(""),
  owner: shortText.default(""),
  responsibilities: list.default([]),
});

export const databaseDataSchema = z.object({
  name: shortText,
  engine: shortText.default(""),
  tables: list.default([]),
  relationships: longText.default(""),
});

export const apiDataSchema = z.object({
  method: z.enum(HTTP_METHODS).default("GET"),
  path: shortText,
  request: longText.default(""),
  response: longText.default(""),
});

export const queueDataSchema = z.object({
  name: shortText,
  broker: shortText.default(""),
  producer: shortText.default(""),
  consumer: shortText.default(""),
});

export const externalDataSchema = z.object({
  provider: shortText,
  purpose: longText.default(""),
  notes: longText.default(""),
});

export const clientDataSchema = z.object({
  name: shortText,
  platform: shortText.default(""),
  responsibilities: list.default([]),
});

export const decisionDataSchema = z.object({
  title: shortText,
  context: longText.default(""),
  alternatives: list.default([]),
  chosen: longText.default(""),
  reasoning: longText.default(""),
  /** Optional link to a persisted TechnicalDecision record. */
  decisionId: z.string().max(64).optional(),
});

export const noteDataSchema = z.object({
  /** Lightweight markdown: **bold**, _italic_, `code`, [links](https://…), - lists. */
  body: longText.default(""),
  references: list.default([]),
});

export const NODE_DATA_SCHEMAS = {
  service: serviceDataSchema,
  database: databaseDataSchema,
  api: apiDataSchema,
  queue: queueDataSchema,
  external: externalDataSchema,
  client: clientDataSchema,
  decision: decisionDataSchema,
  note: noteDataSchema,
} as const;

export type ServiceData = z.infer<typeof serviceDataSchema>;
export type DatabaseData = z.infer<typeof databaseDataSchema>;
export type ApiData = z.infer<typeof apiDataSchema>;
export type QueueData = z.infer<typeof queueDataSchema>;
export type ExternalData = z.infer<typeof externalDataSchema>;
export type ClientData = z.infer<typeof clientDataSchema>;
export type DecisionData = z.infer<typeof decisionDataSchema>;
export type NoteData = z.infer<typeof noteDataSchema>;

export interface NodeDataByKind {
  service: ServiceData;
  database: DatabaseData;
  api: ApiData;
  queue: QueueData;
  external: ExternalData;
  client: ClientData;
  decision: DecisionData;
  note: NoteData;
}

export const NODE_DEFAULTS: { [K in NodeKind]: NodeDataByKind[K] } = {
  service: { name: "New service", description: "", technology: "", owner: "", responsibilities: [] },
  database: { name: "New database", engine: "PostgreSQL", tables: [], relationships: "" },
  api: { method: "GET", path: "/resource", request: "", response: "" },
  queue: { name: "New queue", broker: "", producer: "", consumer: "" },
  external: { provider: "External provider", purpose: "", notes: "" },
  client: { name: "New client", platform: "Web", responsibilities: [] },
  decision: { title: "Open decision", context: "", alternatives: [], chosen: "", reasoning: "" },
  note: { body: "", references: [] },
};

export const NODE_LABELS: Record<NodeKind, string> = {
  service: "Service",
  database: "Database",
  api: "API endpoint",
  queue: "Message queue",
  external: "External service",
  client: "Client application",
  decision: "Technical decision",
  note: "Note",
};

/** Human-readable title of a node, used by search, exports and comments. */
export function nodeTitle(kind: string, data: Record<string, unknown>): string {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  switch (kind) {
    case "api":
      return `${str(data.method) || "GET"} ${str(data.path)}`.trim();
    case "external":
      return str(data.provider) || "External service";
    case "decision":
      return str(data.title) || "Decision";
    case "note": {
      const firstLine = str(data.body).split("\n").find((l) => l.trim().length > 0) ?? "";
      return firstLine.replace(/[*_`#>-]/g, "").trim().slice(0, 60) || "Note";
    }
    default:
      return str(data.name) || NODE_LABELS[kind as NodeKind] || "Node";
  }
}

const finite = z.number().finite();

export const canvasNodeSchema = z
  .object({
    id: z.string().min(1).max(64),
    type: z.enum(NODE_KINDS),
    position: z.object({ x: finite, y: finite }),
    data: z.record(z.string(), z.unknown()),
    width: finite.positive().optional(),
    height: finite.positive().optional(),
    zIndex: finite.optional(),
  })
  .superRefine((node, ctx) => {
    const result = NODE_DATA_SCHEMAS[node.type].safeParse(node.data);
    if (!result.success) {
      for (const issue of result.error.issues) {
        ctx.addIssue({ ...issue, path: ["data", ...issue.path] } as never);
      }
    }
  });

export const edgeDataSchema = z.object({
  relation: z.enum(RELATIONS).default("calls"),
  label: z.string().max(120).default(""),
});
export type EdgeData = z.infer<typeof edgeDataSchema>;

export const canvasEdgeSchema = z.object({
  id: z.string().min(1).max(128),
  source: z.string().min(1).max(64),
  target: z.string().min(1).max(64),
  sourceHandle: z.string().max(64).nullish(),
  targetHandle: z.string().max(64).nullish(),
  type: z.literal("relation").default("relation"),
  data: edgeDataSchema.default({ relation: "calls", label: "" }),
});

export const boardDocumentSchema = z
  .object({
    version: z.literal(1).default(1),
    nodes: z.array(canvasNodeSchema).max(2_000),
    edges: z.array(canvasEdgeSchema).max(5_000),
  })
  .superRefine((doc, ctx) => {
    const ids = new Set<string>();
    doc.nodes.forEach((n, i) => {
      if (ids.has(n.id)) ctx.addIssue({ code: "custom", message: `Duplicate node id ${n.id}`, path: ["nodes", i, "id"] });
      ids.add(n.id);
    });
    doc.edges.forEach((e, i) => {
      if (!ids.has(e.source) || !ids.has(e.target)) {
        ctx.addIssue({ code: "custom", message: `Edge ${e.id} references a missing node`, path: ["edges", i] });
      }
    });
  });

export type CanvasNode = z.infer<typeof canvasNodeSchema>;
export type CanvasEdge = z.infer<typeof canvasEdgeSchema>;
export type BoardDocument = z.infer<typeof boardDocumentSchema>;

export const EMPTY_DOCUMENT: BoardDocument = { version: 1, nodes: [], edges: [] };

/**
 * Strips client-only React Flow fields (selection, measurements, drag state) so
 * that persisted documents are stable and comparable. Edges whose endpoints
 * are missing are dropped rather than rejected, because a concurrent delete
 * can briefly leave a dangling edge in a live document.
 */
export function normalizeDocument(input: { nodes: readonly unknown[]; edges: readonly unknown[] }): BoardDocument {
  const nodes = input.nodes.map((raw) => {
    const n = raw as Record<string, unknown>;
    const out: Record<string, unknown> = {
      id: n.id,
      type: n.type,
      position: n.position,
      data: n.data,
    };
    if (typeof n.width === "number") out.width = n.width;
    if (typeof n.height === "number") out.height = n.height;
    if (typeof n.zIndex === "number") out.zIndex = n.zIndex;
    return out;
  });
  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges = input.edges
    .map((raw) => {
      const e = raw as Record<string, unknown>;
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle ?? null,
        targetHandle: e.targetHandle ?? null,
        type: "relation",
        data: e.data ?? { relation: "calls", label: "" },
      };
    })
    .filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target));
  return boardDocumentSchema.parse({ version: 1, nodes, edges });
}

export interface DocumentDiff {
  addedNodes: string[];
  removedNodes: string[];
  changedNodes: string[];
  addedEdges: number;
  removedEdges: number;
}

/** Compares two documents, describing how `next` differs from `base`. */
export function diffDocuments(base: BoardDocument, next: BoardDocument): DocumentDiff {
  const baseNodes = new Map(base.nodes.map((n) => [n.id, n]));
  const nextNodes = new Map(next.nodes.map((n) => [n.id, n]));
  const addedNodes: string[] = [];
  const removedNodes: string[] = [];
  const changedNodes: string[] = [];
  for (const [id, n] of nextNodes) {
    const b = baseNodes.get(id);
    if (!b) addedNodes.push(id);
    else if (JSON.stringify(b.data) !== JSON.stringify(n.data) || b.type !== n.type) changedNodes.push(id);
  }
  for (const id of baseNodes.keys()) if (!nextNodes.has(id)) removedNodes.push(id);
  const key = (e: CanvasEdge) => `${e.source}>${e.target}:${e.data.relation}`;
  const baseEdges = new Set(base.edges.map(key));
  const nextEdges = new Set(next.edges.map(key));
  let addedEdges = 0;
  let removedEdges = 0;
  for (const k of nextEdges) if (!baseEdges.has(k)) addedEdges++;
  for (const k of baseEdges) if (!nextEdges.has(k)) removedEdges++;
  return { addedNodes, removedNodes, changedNodes, addedEdges, removedEdges };
}
