"use client";

import {
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type EdgeChange,
  type NodeChange,
  type OnDelete,
} from "@xyflow/react";
import { useCanRedo, useCanUndo, useRedo, useStatus, useUndo } from "@liveblocks/react";
import { useLiveblocksFlow } from "@liveblocks/react-flow";
import { useCallback, useMemo, useRef, useState } from "react";
import type { BoardDocument, EdgeData, NodeKind, Relation } from "@stackframe/shared";
import type { AppEdge, AppNode } from "./types";

export type FlowStatus = "local" | "connecting" | "connected" | "reconnecting" | "disconnected";

/** The canvas talks to this interface; Liveblocks and local mode both implement it. */
export interface BoardFlow {
  nodes: AppNode[];
  edges: AppEdge[];
  ready: boolean;
  status: FlowStatus;
  onNodesChange: (changes: NodeChange<AppNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<AppEdge>[]) => void;
  onDelete: OnDelete<AppNode, AppEdge>;
  connect: (connection: Connection) => AppEdge | null;
  addElements: (nodes: AppNode[], edges?: AppEdge[]) => void;
  updateNodeData: (id: string, patch: Record<string, unknown>) => void;
  updateEdgeData: (id: string, patch: Partial<EdgeData>) => void;
  /** Replaces everything (local-mode snapshot restore). Live mode restores server-side. */
  replaceDocument: (doc: BoardDocument) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export function toFlowNodes(doc: BoardDocument): AppNode[] {
  return doc.nodes.map((n) => ({
    id: n.id,
    type: n.type,
    position: n.position,
    data: n.data,
    ...(n.width ? { width: n.width } : {}),
    ...(n.height ? { height: n.height } : {}),
    ...(n.zIndex !== undefined ? { zIndex: n.zIndex } : {}),
  }));
}

export function toFlowEdges(doc: BoardDocument): AppEdge[] {
  return doc.edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? null,
    targetHandle: e.targetHandle ?? null,
    type: "relation",
    data: e.data,
  }));
}

export function newId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return `${prefix}_${Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 12)}`;
}

/** Picks a sensible relationship from what is being connected; users can change it in the inspector. */
export function defaultRelation(sourceKind?: NodeKind, targetKind?: NodeKind): Relation {
  if (targetKind === "database") return "writes";
  if (targetKind === "queue") return "publishes";
  if (sourceKind === "queue") return "consumes";
  if (sourceKind === "decision" || targetKind === "decision" || sourceKind === "note" || targetKind === "note") return "depends";
  return "calls";
}

function edgeFromConnection(connection: Connection, nodes: AppNode[]): AppEdge | null {
  if (!connection.source || !connection.target || connection.source === connection.target) return null;
  const source = nodes.find((n) => n.id === connection.source);
  const target = nodes.find((n) => n.id === connection.target);
  return {
    id: newId("e"),
    source: connection.source,
    target: connection.target,
    sourceHandle: connection.sourceHandle ?? null,
    targetHandle: connection.targetHandle ?? null,
    type: "relation",
    data: { relation: defaultRelation(source?.type, target?.type), label: "" },
  };
}

// ── Liveblocks-backed flow ───────────────────────────────────────────────────

/**
 * Per-viewer state that must never reach storage: Liveblocks applies every
 * change (selection and measurement included) inside a storage mutation, which
 * a read-only room token rejects. Viewers keep these locally instead.
 */
interface ViewerState {
  nodes: Record<string, { selected?: boolean; measured?: AppNode["measured"] }>;
  edges: Record<string, boolean>;
}

const noopDelete: OnDelete<AppNode, AppEdge> = () => undefined;

export function useLiveFlow(initial: BoardDocument, readOnly = false): BoardFlow {
  const flow = useLiveblocksFlow<AppNode, AppEdge>({
    nodes: { initial: toFlowNodes(initial) },
    edges: { initial: toFlowEdges(initial) },
  });
  const [viewer, setViewer] = useState<ViewerState>({ nodes: {}, edges: {} });
  const undo = useUndo();
  const redo = useRedo();
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();
  const status = useStatus();

  const nodes = useMemo(() => {
    const list = (flow.nodes ?? []) as AppNode[];
    if (!readOnly) return list;
    return list.map((n) => {
      const local = viewer.nodes[n.id];
      return local ? { ...n, selected: local.selected ?? false, measured: local.measured ?? n.measured } : { ...n, selected: false };
    });
  }, [flow.nodes, readOnly, viewer.nodes]);
  const edges = useMemo(() => {
    const list = (flow.edges ?? []) as AppEdge[];
    return readOnly ? list.map((e) => ({ ...e, selected: viewer.edges[e.id] ?? false })) : list;
  }, [flow.edges, readOnly, viewer.edges]);

  const viewerNodesChange = useCallback((changes: NodeChange<AppNode>[]) => {
    setViewer((prev) => {
      const next = { ...prev.nodes };
      for (const c of changes) {
        if (c.type === "select") next[c.id] = { ...next[c.id], selected: c.selected };
        else if (c.type === "dimensions" && c.dimensions) next[c.id] = { ...next[c.id], measured: c.dimensions };
      }
      return { ...prev, nodes: next };
    });
  }, []);
  const viewerEdgesChange = useCallback((changes: EdgeChange<AppEdge>[]) => {
    setViewer((prev) => {
      const next = { ...prev.edges };
      for (const c of changes) if (c.type === "select") next[c.id] = c.selected;
      return { ...prev, edges: next };
    });
  }, []);
  const onNodesChange = readOnly ? viewerNodesChange : flow.onNodesChange;
  const onEdgesChange = readOnly ? viewerEdgesChange : flow.onEdgesChange;

  const addElements = useCallback(
    (newNodes: AppNode[], newEdges: AppEdge[] = []) => {
      if (newNodes.length) onNodesChange(newNodes.map((item) => ({ type: "add" as const, item })));
      if (newEdges.length) onEdgesChange(newEdges.map((item) => ({ type: "add" as const, item })));
    },
    [onNodesChange, onEdgesChange],
  );

  const updateNodeData = useCallback(
    (id: string, patch: Record<string, unknown>) => {
      const node = nodes.find((n) => n.id === id);
      if (!node) return;
      onNodesChange([{ type: "replace", id, item: { ...node, data: { ...node.data, ...patch } } }]);
    },
    [nodes, onNodesChange],
  );

  const updateEdgeData = useCallback(
    (id: string, patch: Partial<EdgeData>) => {
      const edge = edges.find((e) => e.id === id);
      if (!edge) return;
      onEdgesChange([{ type: "replace", id, item: { ...edge, data: { relation: "calls", label: "", ...edge.data, ...patch } } }]);
    },
    [edges, onEdgesChange],
  );

  const connect = useCallback(
    (connection: Connection) => {
      const edge = edgeFromConnection(connection, nodes);
      if (edge) onEdgesChange([{ type: "add", item: edge }]);
      return edge;
    },
    [nodes, onEdgesChange],
  );

  const mapStatus: Record<string, FlowStatus> = {
    initial: "connecting",
    connecting: "connecting",
    connected: "connected",
    reconnecting: "reconnecting",
    disconnected: "disconnected",
  };

  return {
    nodes,
    edges,
    ready: !flow.isLoading,
    status: mapStatus[status] ?? "connecting",
    onNodesChange,
    onEdgesChange,
    onDelete: readOnly ? noopDelete : flow.onDelete,
    connect,
    addElements,
    updateNodeData,
    updateEdgeData,
    replaceDocument: () => {
      /* Restores in live mode are applied server-side to the room's storage. */
    },
    undo,
    redo,
    canUndo,
    canRedo,
  };
}

// ── Local (single-user) flow ─────────────────────────────────────────────────

interface Snapshot {
  nodes: AppNode[];
  edges: AppEdge[];
}

const HISTORY_LIMIT = 100;

/** Single-user mode used when Liveblocks is not configured: React state plus an undo stack. */
export function useLocalFlow(initial: BoardDocument): BoardFlow {
  const [state, setState] = useState<Snapshot>(() => ({ nodes: toFlowNodes(initial), edges: toFlowEdges(initial) }));
  const stateRef = useRef(state);
  const past = useRef<Snapshot[]>([]);
  const future = useRef<Snapshot[]>([]);
  const dragOrigin = useRef<Snapshot | null>(null);
  const [counts, setCounts] = useState({ past: 0, future: 0 });
  const sync = useCallback(() => setCounts({ past: past.current.length, future: future.current.length }), []);

  const set = useCallback((next: Snapshot) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const record = useCallback((before: Snapshot) => {
    past.current = [...past.current.slice(-HISTORY_LIMIT + 1), before];
    future.current = [];
    sync();
  }, [sync]);

  /** Applies a change, recording history unless it's a transient (selection/measurement/drag) update. */
  const commit = useCallback(
    (next: (prev: Snapshot) => Snapshot, recordable: boolean) => {
      const before = stateRef.current;
      const after = next(before);
      if (after === before) return;
      if (recordable) record(before);
      set(after);
    },
    [record, set],
  );

  const onNodesChange = useCallback(
    (all: NodeChange<AppNode>[]) => {
      // Removals arrive through onDelete as one atomic change (nodes + their edges).
      const changes = all.filter((c) => c.type !== "remove");
      if (!changes.length) return;
      let recordable = false;
      for (const c of changes) {
        if (c.type === "position") {
          if (c.dragging === true && !dragOrigin.current) dragOrigin.current = stateRef.current;
          if (c.dragging === false && dragOrigin.current) {
            record(dragOrigin.current);
            dragOrigin.current = null;
          } else if (c.dragging === undefined) {
            recordable = true; // keyboard nudges
          }
        } else if (c.type === "add" || c.type === "replace") {
          recordable = true;
        } else if (c.type === "dimensions" && c.resizing === false) {
          recordable = true;
        }
      }
      commit((prev) => ({ ...prev, nodes: applyNodeChanges(changes, prev.nodes) }), recordable);
    },
    [commit, record],
  );

  const onEdgesChange = useCallback(
    (all: EdgeChange<AppEdge>[]) => {
      const changes = all.filter((c) => c.type !== "remove");
      if (!changes.length) return;
      const recordable = changes.some((c) => c.type !== "select");
      commit((prev) => ({ ...prev, edges: applyEdgeChanges(changes, prev.edges) }), recordable);
    },
    [commit],
  );

  const onDelete = useCallback<OnDelete<AppNode, AppEdge>>(
    ({ nodes, edges }) => {
      const nodeIds = new Set(nodes.map((n) => n.id));
      const edgeIds = new Set(edges.map((e) => e.id));
      commit(
        (prev) => ({
          nodes: prev.nodes.filter((n) => !nodeIds.has(n.id)),
          edges: prev.edges.filter((e) => !edgeIds.has(e.id) && !nodeIds.has(e.source) && !nodeIds.has(e.target)),
        }),
        true,
      );
    },
    [commit],
  );

  const addElements = useCallback(
    (newNodes: AppNode[], newEdges: AppEdge[] = []) =>
      commit((prev) => ({ nodes: [...prev.nodes, ...newNodes], edges: [...prev.edges, ...newEdges] }), true),
    [commit],
  );

  const updateNodeData = useCallback(
    (id: string, patch: Record<string, unknown>) =>
      commit(
        (prev) => ({ ...prev, nodes: prev.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)) }),
        true,
      ),
    [commit],
  );

  const updateEdgeData = useCallback(
    (id: string, patch: Partial<EdgeData>) =>
      commit(
        (prev) => ({
          ...prev,
          edges: prev.edges.map((e) =>
            e.id === id ? { ...e, data: { relation: "calls" as Relation, label: "", ...e.data, ...patch } } : e,
          ),
        }),
        true,
      ),
    [commit],
  );

  const connect = useCallback(
    (connection: Connection) => {
      const edge = edgeFromConnection(connection, stateRef.current.nodes);
      if (edge) commit((prev) => ({ ...prev, edges: [...prev.edges, edge] }), true);
      return edge;
    },
    [commit],
  );

  const replaceDocument = useCallback(
    (doc: BoardDocument) => {
      past.current = [];
      future.current = [];
      sync();
      set({ nodes: toFlowNodes(doc), edges: toFlowEdges(doc) });
    },
    [set, sync],
  );

  const undo = useCallback(() => {
    const prev = past.current[past.current.length - 1];
    if (!prev) return;
    past.current = past.current.slice(0, -1);
    future.current = [stateRef.current, ...future.current];
    sync();
    set(prev);
  }, [set, sync]);

  const redo = useCallback(() => {
    const next = future.current[0];
    if (!next) return;
    future.current = future.current.slice(1);
    past.current = [...past.current, stateRef.current];
    sync();
    set(next);
  }, [set, sync]);

  return {
    nodes: state.nodes,
    edges: state.edges,
    ready: true,
    status: "local",
    onNodesChange,
    onEdgesChange,
    onDelete,
    connect,
    addElements,
    updateNodeData,
    updateEdgeData,
    replaceDocument,
    undo,
    redo,
    canUndo: counts.past > 0,
    canRedo: counts.future > 0,
  };
}
