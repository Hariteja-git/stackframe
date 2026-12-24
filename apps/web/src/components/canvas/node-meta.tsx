import {
  AppWindow,
  Boxes,
  Cloud,
  Database,
  GitFork,
  ListOrdered,
  Route,
  StickyNote,
  type LucideIcon,
} from "lucide-react";
import { NODE_LABELS, type NodeKind, type Relation } from "@stackframe/shared";

export interface NodeMeta {
  kind: NodeKind;
  label: string;
  icon: LucideIcon;
  /** Keyboard shortcut used by the add-node menu. */
  shortcut: string;
  hint: string;
}

export const NODE_META: Record<NodeKind, NodeMeta> = {
  service: { kind: "service", label: NODE_LABELS.service, icon: Boxes, shortcut: "S", hint: "A deployable unit with its own responsibilities" },
  database: { kind: "database", label: NODE_LABELS.database, icon: Database, shortcut: "D", hint: "Tables or collections and how they relate" },
  api: { kind: "api", label: NODE_LABELS.api, icon: Route, shortcut: "A", hint: "One HTTP endpoint with its contract" },
  queue: { kind: "queue", label: NODE_LABELS.queue, icon: ListOrdered, shortcut: "Q", hint: "A topic or queue between producers and consumers" },
  external: { kind: "external", label: NODE_LABELS.external, icon: Cloud, shortcut: "E", hint: "A third-party provider you integrate with" },
  client: { kind: "client", label: NODE_LABELS.client, icon: AppWindow, shortcut: "C", hint: "Web, mobile or desktop app your users touch" },
  decision: { kind: "decision", label: NODE_LABELS.decision, icon: GitFork, shortcut: "R", hint: "A choice, its alternatives and the reasoning" },
  note: { kind: "note", label: NODE_LABELS.note, icon: StickyNote, shortcut: "N", hint: "Free text, links and references" },
};

export const NODE_ORDER: NodeKind[] = ["service", "database", "api", "queue", "external", "client", "decision", "note"];

export interface RelationStyle {
  color: string;
  dash?: string;
  width: number;
  animated?: boolean;
  /** Open arrowheads read as "weaker" relationships. */
  openArrow?: boolean;
}

export const RELATION_STYLES: Record<Relation, RelationStyle> = {
  calls: { color: "var(--rel-calls)", width: 1.6 },
  reads: { color: "var(--rel-reads)", dash: "6 5", width: 1.6 },
  writes: { color: "var(--rel-writes)", width: 2.4 },
  publishes: { color: "var(--rel-publishes)", dash: "2 5", width: 2, animated: true },
  consumes: { color: "var(--rel-consumes)", dash: "9 4 2 4", width: 1.8 },
  depends: { color: "var(--rel-depends)", dash: "12 6", width: 1.4, openArrow: true },
};

export const METHOD_STYLES: Record<string, string> = {
  GET: "bg-[#e7efff] text-[#1f4fb8]",
  POST: "bg-[#ddf4ea] text-[#0a6e52]",
  PUT: "bg-[#fff0d6] text-[#8a4b00]",
  PATCH: "bg-[#fff0d6] text-[#8a4b00]",
  DELETE: "bg-[#fde4e4] text-[#a51d1d]",
};
