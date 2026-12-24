import { type BoardDocument, type NodeKind, type Relation, RELATION_LABELS, nodeTitle } from "./canvas.js";

/** Node kinds that have a meaningful Mermaid flowchart representation. Notes are omitted. */
export const MERMAID_SUPPORTED: readonly NodeKind[] = [
  "service",
  "database",
  "api",
  "queue",
  "external",
  "client",
  "decision",
];

const SHAPES: Record<Exclude<NodeKind, "note">, [string, string]> = {
  service: ["[", "]"],
  database: ["[(", ")]"],
  api: ["([", "])"],
  queue: [">", "]"],
  external: ["{{", "}}"],
  client: ["[/", "/]"],
  decision: ["{", "}"],
};

const ARROWS: Record<Relation, string> = {
  calls: "-->",
  reads: "-.->",
  writes: "==>",
  publishes: "-->",
  consumes: "-.->",
  depends: "-.-",
};

function mermaidId(id: string, used: Map<string, string>): string {
  const existing = used.get(id);
  if (existing) return existing;
  let base = id.replace(/[^A-Za-z0-9_]/g, "_");
  if (!/^[A-Za-z]/.test(base)) base = `n_${base}`;
  let candidate = base;
  let i = 2;
  const taken = new Set(used.values());
  while (taken.has(candidate)) candidate = `${base}_${i++}`;
  used.set(id, candidate);
  return candidate;
}

/** Escapes text for use inside a quoted Mermaid label. */
export function escapeMermaid(text: string): string {
  return text
    .replace(/\r?\n/g, " ")
    .replace(/"/g, "#quot;")
    .replace(/</g, "#lt;")
    .replace(/>/g, "#gt;")
    .replace(/\|/g, "#124;")
    .trim();
}

export interface MermaidResult {
  source: string;
  skippedNodes: number;
}

export function toMermaid(doc: BoardDocument, direction: "LR" | "TB" = "LR"): MermaidResult {
  const ids = new Map<string, string>();
  const lines: string[] = [`flowchart ${direction}`];
  let skippedNodes = 0;
  const included = new Set<string>();

  const sorted = [...doc.nodes].sort((a, b) => a.position.x - b.position.x || a.position.y - b.position.y);
  for (const node of sorted) {
    if (node.type === "note") {
      skippedNodes++;
      continue;
    }
    const [open, close] = SHAPES[node.type];
    const label = escapeMermaid(nodeTitle(node.type, node.data)) || node.type;
    lines.push(`  ${mermaidId(node.id, ids)}${open}"${label}"${close}`);
    included.add(node.id);
  }

  for (const edge of doc.edges) {
    if (!included.has(edge.source) || !included.has(edge.target)) continue;
    const relation = edge.data.relation;
    const label = escapeMermaid(edge.data.label || RELATION_LABELS[relation].toLowerCase());
    lines.push(`  ${mermaidId(edge.source, ids)} ${ARROWS[relation]}|"${label}"| ${mermaidId(edge.target, ids)}`);
  }

  return { source: lines.join("\n") + "\n", skippedNodes };
}
