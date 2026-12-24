"use client";

import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  useReactFlow,
  type Connection,
  type IsValidConnection,
  type Node,
} from "@xyflow/react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  NODE_DEFAULTS,
  normalizeDocument,
  nodeTitle,
  type BoardDetail,
  type BoardDocument,
  type NodeKind,
  type Relation,
  RELATIONS,
  RELATION_LABELS,
} from "@stackframe/shared";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Button } from "@/components/ui/button";
import { useComments, useMe, useMembers, useUpdateBoard } from "@/lib/queries";
import { newId, type BoardFlow } from "./board-flow";
import { findFreeSpot } from "./placement";
import { CanvasContext } from "./canvas-context";
import { exportJson, exportMermaid, exportPng, exportSvg, mermaidSource } from "./export";
import { EdgeInspector, NodeInspector } from "./inspector";
import { NODE_META, NODE_ORDER } from "./node-meta";
import { nodeTypes } from "./nodes";
import { CommentsPanel } from "./panels/comments-panel";
import { DecisionsPanel } from "./panels/decisions-panel";
import { HistoryPanel } from "./panels/history-panel";
import { edgeTypes } from "./relation-edge";
import { SearchDialog } from "./search-dialog";
import { ShareDialog } from "./share-dialog";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { CanvasToolbar, NODE_DRAG_MIME, ZoomControls, type Tool } from "./toolbar";
import { TopBar, type PanelId } from "./top-bar";
import type { AppEdge, AppNode } from "./types";
import { useCheckpoint } from "./use-checkpoint";
import type { Collab } from "./use-live-collab";

const NOTE_SIZE = { width: 240, height: 150 };
const PASTE_OFFSET = 32;

type MenuTarget = { kind: "pane"; position: { x: number; y: number } } | { kind: "node"; id: string } | { kind: "edge"; id: string } | null;

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return Boolean(el.closest("input, textarea, select, [contenteditable='true'], [role='dialog'], [role='menu'], [role='listbox']"));
}

export interface BoardEditorProps {
  board: BoardDetail;
  flow: BoardFlow;
  collab?: Collab;
  /** Rendered inside React Flow (Liveblocks cursors). */
  overlay?: ReactNode;
  onRestored: (detail: BoardDetail) => void;
}

export function BoardEditor(props: BoardEditorProps) {
  return (
    <ReactFlowProvider>
      <EditorInner {...props} />
    </ReactFlowProvider>
  );
}

function EditorInner({ board, flow, collab, overlay, onRestored }: BoardEditorProps) {
  const readOnly = board.role !== "EDITOR";
  const canManage = board.role === "EDITOR" && board.workspace.role !== "VIEWER";
  const rf = useReactFlow<AppNode, AppEdge>();
  const me = useMe();
  const members = useMembers(board.workspaceId);
  const comments = useComments(board.id);
  const updateBoard = useUpdateBoard(board);

  const [tool, setTool] = useState<Tool>("select");
  /** The panel the person chose. The inspector is not stored: it follows the selection. */
  const [chosenPanel, setPanel] = useState<Exclude<PanelId, "inspect"> | null>(null);
  /** Selection id whose inspector the person closed, so it stays closed until the selection changes. */
  const [inspectorClosedFor, setInspectorClosedFor] = useState<string | null>(null);
  const [commentNodeId, setCommentNodeId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [minimap, setMinimap] = useState(false);
  const [highlighted, setHighlighted] = useState<Set<string>>(new Set());
  const [menuTarget, setMenuTarget] = useState<MenuTarget>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const clipboard = useRef<{ nodes: AppNode[]; edges: AppEdge[]; pastes: number } | null>(null);

  const { nodes, edges } = flow;
  const checkpoint = useCheckpoint(board.id, nodes, edges, !readOnly && flow.ready, board.document);

  // Leaving: save anything pending first, because navigating away cancels the autosave timer.
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [unsavedOnLeave, setUnsavedOnLeave] = useState(false);
  const workspaceHome = `/app/${board.workspaceId}`;
  const leave = useCallback(async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      await checkpoint.flush();
      router.push(workspaceHome);
    } catch {
      setLeaving(false);
      // In realtime mode every edit is already in the shared room, so nothing is lost.
      if (flow.status === "local") setUnsavedOnLeave(true);
      else router.push(workspaceHome);
    }
  }, [leaving, checkpoint, router, workspaceHome, flow.status]);

  const selectedNodes = useMemo(() => nodes.filter((n) => n.selected), [nodes]);
  const selectedEdges = useMemo(() => edges.filter((e) => e.selected), [edges]);
  const inspectedNode = selectedNodes.length === 1 && selectedEdges.length === 0 ? selectedNodes[0] : undefined;
  const inspectedEdge = selectedEdges.length === 1 && selectedNodes.length === 0 ? selectedEdges[0] : undefined;
  const selectionKey = selectedNodes.map((n) => n.id).join(",");

  // Share my selection with collaborators.
  const setMySelection = collab?.setMySelection;
  useEffect(() => {
    setMySelection?.(selectionKey ? selectionKey.split(",") : []);
  }, [selectionKey, setMySelection]);

  const inspectedId = inspectedNode?.id ?? inspectedEdge?.id ?? null;
  const panel: PanelId | null = chosenPanel ?? (inspectedId && inspectorClosedFor !== inspectedId ? "inspect" : null);
  const openInspector = useCallback(() => {
    setPanel(null);
    setInspectorClosedFor(null);
  }, []);
  const closeInspector = useCallback(() => setInspectorClosedFor(inspectedId), [inspectedId]);

  const commentCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of comments.data ?? []) if (c.nodeId && !c.resolved) counts[c.nodeId] = (counts[c.nodeId] ?? 0) + 1;
    return counts;
  }, [comments.data]);
  const openThreads = (comments.data ?? []).filter((c) => !c.resolved).length;

  // ── Selection helpers ──────────────────────────────────────────────────────

  const selectOnly = useCallback(
    (ids: string[], edgeIds: string[] = []) => {
      const idSet = new Set(ids);
      const edgeSet = new Set(edgeIds);
      flow.onNodesChange(nodes.filter((n) => Boolean(n.selected) !== idSet.has(n.id)).map((n) => ({ type: "select", id: n.id, selected: idSet.has(n.id) })));
      flow.onEdgesChange(edges.filter((e) => Boolean(e.selected) !== edgeSet.has(e.id)).map((e) => ({ type: "select", id: e.id, selected: edgeSet.has(e.id) })));
    },
    [flow, nodes, edges],
  );

  const flash = useCallback((ids: string[]) => {
    setHighlighted(new Set(ids));
    setTimeout(() => setHighlighted(new Set()), 1600);
  }, []);

  const locate = useCallback(
    (nodeId: string) => {
      if (!nodes.some((n) => n.id === nodeId)) return;
      void rf.fitView({ nodes: [{ id: nodeId }], duration: 420, maxZoom: 1.25, padding: 0.8 });
      selectOnly([nodeId]);
      flash([nodeId]);
    },
    [nodes, rf, selectOnly, flash],
  );

  // ── Creating & editing ─────────────────────────────────────────────────────

  const viewportCenter = useCallback(() => {
    const rect = wrapper.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return rf.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
  }, [rf]);

  const addNode = useCallback(
    (kind: NodeKind, at?: { x: number; y: number }) => {
      if (readOnly) return;
      const base = at ?? viewportCenter();
      const snap = (v: number) => Math.round(v / 8) * 8;
      let position = { x: snap(base.x - 120), y: snap(base.y - 40) };
      if (!at) position = findFreeSpot(position, nodes);
      const id = newId("n");
      const node: AppNode = {
        id,
        type: kind,
        position,
        data: structuredClone(NODE_DEFAULTS[kind]) as Record<string, unknown>,
        ...(kind === "note" ? NOTE_SIZE : {}),
      };
      selectOnly([]);
      flow.addElements([{ ...node, selected: true }]);
      setInspectorClosedFor(null);
    },
    [readOnly, viewportCenter, selectOnly, flow, nodes],
  );

  const cloneElements = useCallback(
    (source: AppNode[], sourceEdges: AppEdge[], offset: number) => {
      const idMap = new Map(source.map((n) => [n.id, newId("n")]));
      const clones: AppNode[] = source.map((n) => ({
        id: idMap.get(n.id)!,
        type: n.type,
        position: { x: n.position.x + offset, y: n.position.y + offset },
        data: structuredClone(n.data),
        ...(n.width ? { width: n.width } : {}),
        ...(n.height ? { height: n.height } : {}),
        selected: true,
      }));
      const cloneEdges: AppEdge[] = sourceEdges
        .filter((e) => idMap.has(e.source) && idMap.has(e.target))
        .map((e) => ({ ...e, id: newId("e"), source: idMap.get(e.source)!, target: idMap.get(e.target)!, selected: false, data: structuredClone(e.data) }));
      selectOnly([]);
      flow.addElements(clones, cloneEdges);
    },
    [flow, selectOnly],
  );

  const duplicate = useCallback(() => {
    if (readOnly || !selectedNodes.length) return;
    cloneElements(selectedNodes, edges, PASTE_OFFSET);
  }, [readOnly, selectedNodes, edges, cloneElements]);

  const copy = useCallback(() => {
    if (!selectedNodes.length) return;
    const ids = new Set(selectedNodes.map((n) => n.id));
    clipboard.current = { nodes: selectedNodes, edges: edges.filter((e) => ids.has(e.source) && ids.has(e.target)), pastes: 0 };
  }, [selectedNodes, edges]);

  const paste = useCallback(() => {
    const clip = clipboard.current;
    if (readOnly || !clip) return;
    clip.pastes += 1;
    cloneElements(clip.nodes, clip.edges, PASTE_OFFSET * clip.pastes);
  }, [readOnly, cloneElements]);

  const deleteSelection = useCallback(
    (nodeIds = selectedNodes.map((n) => n.id), edgeIds = selectedEdges.map((e) => e.id)) => {
      if (readOnly) return;
      void rf.deleteElements({ nodes: nodeIds.map((id) => ({ id })), edges: edgeIds.map((id) => ({ id })) });
    },
    [readOnly, rf, selectedNodes, selectedEdges],
  );

  const openComments = useCallback((nodeId: string | null) => {
    setCommentNodeId(nodeId);
    setPanel("comments");
  }, []);

  const togglePanel = useCallback(
    (id: PanelId) => {
      if (id === "inspect") return openInspector();
      setPanel((p) => (p === id ? null : id));
      if (id === "comments") setCommentNodeId(null);
    },
    [openInspector],
  );

  const currentDocument = useCallback((): BoardDocument => normalizeDocument({ nodes: rf.getNodes(), edges: rf.getEdges() }), [rf]);

  const handleExport = useCallback(
    async (kind: "png" | "svg" | "mermaid" | "mermaid-copy" | "json") => {
      try {
        const all = rf.getNodes();
        if (kind === "png") await exportPng(all, board.name);
        if (kind === "svg") await exportSvg(all, board.name);
        if (kind === "json") exportJson(all, rf.getEdges(), board.name);
        if (kind === "mermaid" || kind === "mermaid-copy") {
          const result = kind === "mermaid" ? exportMermaid(all, rf.getEdges(), board.name) : mermaidSource(all, rf.getEdges());
          if (kind === "mermaid-copy") await navigator.clipboard.writeText(result.source);
          toast.success(kind === "mermaid" ? "Mermaid file downloaded" : "Mermaid copied to clipboard", {
            description: result.skippedNodes ? `${result.skippedNodes} note${result.skippedNodes === 1 ? "" : "s"} left out: Mermaid flowcharts have no equivalent.` : undefined,
          });
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Export failed.");
      }
    },
    [rf, board.name],
  );

  // ── Keyboard shortcuts ─────────────────────────────────────────────────────

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) {
        // Escape in a side-panel field hands the keyboard back to the canvas.
        const el = e.target as HTMLElement;
        if (e.key === "Escape" && el.closest("[data-board-panel]")) el.blur();
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (mod && key === "k") {
        e.preventDefault();
        setSearchOpen(true);
      } else if (mod && key === "z" && !readOnly) {
        e.preventDefault();
        if (e.shiftKey) flow.redo();
        else flow.undo();
      } else if (mod && key === "y" && !readOnly) {
        e.preventDefault();
        flow.redo();
      } else if (mod && key === "d") {
        e.preventDefault();
        duplicate();
      } else if (mod && key === "c") {
        copy();
      } else if (mod && key === "v") {
        paste();
      } else if (mod && key === "a") {
        e.preventDefault();
        selectOnly(nodes.map((n) => n.id));
      } else if (!mod && !e.altKey) {
        if (e.key === "?") setShortcutsOpen(true);
        else if (e.key === "Escape") {
          selectOnly([]);
          setPanel(null);
        } else if (key === "v" && !e.shiftKey) setTool("select");
        else if (key === "h") setTool("pan");
        else if (key === "m") setMinimap((m) => !m);
        else if (e.key === "!" || (e.shiftKey && e.code === "Digit1")) void rf.fitView({ duration: 260, padding: 0.2 });
        else if (e.key === "+" || e.key === "=") void rf.zoomIn({ duration: 160 });
        else if (e.key === "-") void rf.zoomOut({ duration: 160 });
        else if (!readOnly && !e.shiftKey) {
          const kind = NODE_ORDER.find((k) => NODE_META[k].shortcut.toLowerCase() === key);
          if (kind) {
            e.preventDefault();
            addNode(kind, pointer.current ?? undefined);
          }
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flow, readOnly, duplicate, copy, paste, selectOnly, nodes, rf, addNode]);

  // ── React Flow handlers ────────────────────────────────────────────────────

  const isValidConnection = useCallback<IsValidConnection<AppEdge>>((c) => c.source !== c.target, []);

  const onConnect = useCallback(
    (c: Connection) => {
      const edge = flow.connect(c);
      if (edge) toast(`Connected: ${RELATION_LABELS[edge.data!.relation].toLowerCase()}`, { description: "Select the line to change the relationship.", duration: 2200 });
    },
    [flow],
  );

  const onDrop = useCallback(
    (e: DragEvent) => {
      const kind = e.dataTransfer.getData(NODE_DRAG_MIME) as NodeKind;
      if (!kind || !NODE_META[kind]) return;
      e.preventDefault();
      addNode(kind, rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
    },
    [addNode, rf],
  );

  const titleOf = (id: string) => {
    const n = nodes.find((x) => x.id === id);
    return n ? nodeTitle(n.type as NodeKind, n.data) : "Unknown";
  };

  const contextValue = useMemo(
    () => ({
      readOnly,
      commentCounts,
      remoteSelections: collab?.remoteSelections ?? {},
      highlighted,
      openComments: (id: string) => openComments(id),
    }),
    [readOnly, commentCounts, collab?.remoteSelections, highlighted, openComments],
  );

  const menuNode = menuTarget?.kind === "node" ? nodes.find((n) => n.id === menuTarget.id) : undefined;
  const menuEdge = menuTarget?.kind === "edge" ? edges.find((e) => e.id === menuTarget.id) : undefined;

  return (
    <CanvasContext.Provider value={contextValue}>
      <div className="flex h-dvh flex-col bg-paper">
        <AlertDialog open={unsavedOnLeave} onOpenChange={setUnsavedOnLeave}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Your latest changes aren&apos;t saved</AlertDialogTitle>
              <AlertDialogDescription>
                Stackframe couldn&apos;t reach the server to save them, so leaving now would lose them. Stay and it keeps retrying,
                or check your connection.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Stay on the board</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={() => router.push(workspaceHome)}>
                Leave without saving
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <TopBar
          board={board}
          canManage={canManage}
          onRename={(name) => updateBoard.mutate({ name }, { onError: (e) => toast.error(e.message) })}
          saveState={checkpoint.state}
          status={flow.status}
          collaborators={collab?.collaborators ?? null}
          panel={panel}
          onPanel={togglePanel}
          openComments={openThreads}
          onShare={() => setShareOpen(true)}
          onShortcuts={() => setShortcutsOpen(true)}
          onLeave={() => void leave()}
          leaving={leaving}
          onExport={(k) => void handleExport(k)}
        />
        <div className="relative flex min-h-0 flex-1">
          <div ref={wrapper} className="relative min-w-0 flex-1" data-testid="canvas">
            <ContextMenu onOpenChange={(open) => !open && setMenuTarget(null)}>
              <ContextMenuTrigger asChild>
                <div className="absolute inset-0">
                  <ReactFlow<AppNode, AppEdge>
                    nodes={nodes}
                    edges={edges}
                    nodeTypes={nodeTypes}
                    edgeTypes={edgeTypes}
                    onNodesChange={flow.onNodesChange}
                    onEdgesChange={flow.onEdgesChange}
                    onDelete={flow.onDelete}
                    onConnect={onConnect}
                    isValidConnection={isValidConnection}
                    connectionMode={ConnectionMode.Loose}
                    connectionLineStyle={{ stroke: "var(--ink)", strokeWidth: 1.6, strokeDasharray: "4 4" }}
                    defaultEdgeOptions={{ type: "relation" }}
                    fitView={nodes.length > 0}
                    fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
                    minZoom={0.1}
                    maxZoom={2.5}
                    snapToGrid
                    snapGrid={[8, 8]}
                    panOnScroll
                    zoomOnPinch
                    panOnDrag={tool === "pan" ? true : [1, 2]}
                    selectionOnDrag={tool === "select"}
                    selectionMode={SelectionMode.Partial}
                    panActivationKeyCode="Space"
                    multiSelectionKeyCode={["Shift", "Meta", "Control"]}
                    deleteKeyCode={readOnly ? null : ["Delete", "Backspace"]}
                    nodesDraggable={!readOnly}
                    nodesConnectable={!readOnly}
                    edgesFocusable
                    elementsSelectable
                    onlyRenderVisibleElements={nodes.length > 300}
                    onPaneClick={() => {
                      // The pane doesn't take focus, so release any field still holding it.
                      const active = document.activeElement as HTMLElement | null;
                      if (active?.closest("[data-board-panel]")) active.blur();
                    }}
                    onPaneMouseMove={(e) => (pointer.current = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }))}
                    onPaneMouseLeave={() => (pointer.current = null)}
                    onNodeDoubleClick={openInspector}
                    onNodeContextMenu={(_, node) => {
                      if (!node.selected) selectOnly([node.id]);
                      setMenuTarget({ kind: "node", id: node.id });
                    }}
                    onEdgeContextMenu={(_, edge) => {
                      selectOnly([], [edge.id]);
                      setMenuTarget({ kind: "edge", id: edge.id });
                    }}
                    onPaneContextMenu={(e) => setMenuTarget({ kind: "pane", position: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }) })}
                    onDragOver={(e) => {
                      if (e.dataTransfer.types.includes(NODE_DRAG_MIME)) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "copy";
                      }
                    }}
                    onDrop={onDrop}
                    className={tool === "pan" ? "cursor-grab" : undefined}
                    aria-label={`${board.name} canvas`}
                  >
                    <Background id="minor" variant={BackgroundVariant.Lines} gap={8} lineWidth={0.5} color="rgb(22 24 29 / 0.045)" />
                    <Background id="major" variant={BackgroundVariant.Lines} gap={40} lineWidth={0.75} color="rgb(22 24 29 / 0.07)" />
                    {minimap && (
                      <MiniMap
                        position="bottom-right"
                        className="!bottom-16"
                        pannable
                        zoomable
                        nodeStrokeWidth={2}
                        nodeColor={(n: Node) => (n.selected ? "var(--marker)" : "var(--rule-strong)")}
                        ariaLabel="Minimap"
                      />
                    )}
                    {overlay}
                  </ReactFlow>
                </div>
              </ContextMenuTrigger>
              <CanvasMenu
                target={menuTarget}
                node={menuNode}
                edge={menuEdge}
                readOnly={readOnly}
                selectedCount={selectedNodes.length}
                onAdd={(kind) => menuTarget?.kind === "pane" && addNode(kind, menuTarget.position)}
                onDuplicate={duplicate}
                onDelete={() => deleteSelection()}
                onComment={() => menuNode && openComments(menuNode.id)}
                onInspect={openInspector}
                onRelation={(relation) => menuEdge && flow.updateEdgeData(menuEdge.id, { relation })}
                onFit={() => void rf.fitView({ duration: 260, padding: 0.2 })}
                onSelectAll={() => selectOnly(nodes.map((n) => n.id))}
              />
            </ContextMenu>

            {flow.ready && nodes.length === 0 && <EmptyCanvas readOnly={readOnly} onAdd={addNode} />}

            <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center px-4">
              <CanvasToolbar
                tool={tool}
                onTool={setTool}
                onAdd={(k) => addNode(k)}
                onUndo={flow.undo}
                onRedo={flow.redo}
                canUndo={flow.canUndo}
                canRedo={flow.canRedo}
                onSearch={() => setSearchOpen(true)}
                readOnly={readOnly}
              />
            </div>
            <div className="pointer-events-none absolute right-4 bottom-4 hidden lg:block">
              <ZoomControls minimap={minimap} onMinimap={() => setMinimap((m) => !m)} />
            </div>
          </div>

          <AnimatePresence initial={false}>
            {panel && (
              <motion.aside
                key="panel"
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 340, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 40 }}
                className="absolute inset-y-0 right-0 z-20 max-w-full shrink-0 overflow-hidden border-l border-rule bg-surface shadow-[var(--shadow-float)] sm:relative sm:z-auto sm:shadow-none"
                aria-label="Board side panel"
                data-board-panel=""
              >
                <div className="h-full w-[min(340px,100vw)]">
                  {panel === "inspect" && inspectedNode && (
                    <NodeInspector
                      node={inspectedNode}
                      readOnly={readOnly}
                      onUpdate={(patch) => flow.updateNodeData(inspectedNode.id, patch)}
                      onDuplicate={duplicate}
                      onDelete={() => deleteSelection([inspectedNode.id], [])}
                      onComment={() => openComments(inspectedNode.id)}
                      onClose={closeInspector}
                    />
                  )}
                  {panel === "inspect" && inspectedEdge && (
                    <EdgeInspector
                      edge={inspectedEdge}
                      readOnly={readOnly}
                      sourceName={titleOf(inspectedEdge.source)}
                      targetName={titleOf(inspectedEdge.target)}
                      onUpdate={(patch) => flow.updateEdgeData(inspectedEdge.id, patch)}
                      onDelete={() => deleteSelection([], [inspectedEdge.id])}
                      onClose={closeInspector}
                    />
                  )}
                  {panel === "comments" && (
                    <CommentsPanel
                      boardId={board.id}
                      nodes={nodes}
                      members={members.data ?? []}
                      focusNodeId={commentNodeId}
                      onClearFocus={() => setCommentNodeId(null)}
                      onLocate={locate}
                      canModerate={board.role === "EDITOR"}
                      currentUserId={me.data?.user.id ?? null}
                    />
                  )}
                  {panel === "decisions" && (
                    <DecisionsPanel
                      boardId={board.id}
                      nodes={nodes}
                      canEdit={!readOnly}
                      selectedNodeId={selectedNodes.length === 1 ? selectedNodes[0]!.id : null}
                      onLocate={locate}
                    />
                  )}
                  {panel === "history" && (
                    <HistoryPanel
                      boardId={board.id}
                      canEdit={!readOnly}
                      getDocument={currentDocument}
                      onRestored={(detail) => {
                        if (flow.status === "local") {
                          checkpoint.markSaved(detail.document);
                          flow.replaceDocument(detail.document);
                        }
                        onRestored(detail);
                        requestAnimationFrame(() => void rf.fitView({ duration: 300, padding: 0.25, maxZoom: 1 }));
                      }}
                    />
                  )}
                </div>
              </motion.aside>
            )}
          </AnimatePresence>
        </div>
      </div>

      <SearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        nodes={nodes}
        onPick={(node) => locate(node.id)}
      />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <ShareDialog open={shareOpen} onOpenChange={setShareOpen} board={board} members={members.data ?? []} canManage={canManage} />
    </CanvasContext.Provider>
  );
}

function EmptyCanvas({ readOnly, onAdd }: { readOnly: boolean; onAdd: (kind: NodeKind) => void }) {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="pointer-events-auto max-w-sm rounded-[12px] border border-rule bg-surface/95 px-6 py-5 shadow-[var(--shadow-float)]"
        data-testid="empty-canvas"
      >
        {readOnly ? (
          <>
            <p className="font-display text-[19px] font-semibold text-ink">Nothing here yet</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-graphite">When an editor adds services and connections, they&apos;ll appear here.</p>
          </>
        ) : (
          <>
            <p className="font-display text-[19px] font-semibold text-ink">Start with what you already know</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-graphite">
              Add the services, data stores and clients that exist today, then draw how they talk. Drag from a node&apos;s edge to connect it.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {(["service", "database", "client"] as const).map((kind) => {
                const Icon = NODE_META[kind].icon;
                return (
                  <Button key={kind} variant="outline" size="sm" onClick={() => onAdd(kind)} data-testid={`empty-add-${kind}`}>
                    <Icon />
                    {NODE_META[kind].label}
                  </Button>
                );
              })}
            </div>
            <p className="mt-3 text-[12px] text-pencil">Tip: press S, D or A with the pointer over the canvas.</p>
          </>
        )}
      </motion.div>
    </div>
  );
}

function CanvasMenu({
  target,
  node,
  edge,
  readOnly,
  selectedCount,
  onAdd,
  onDuplicate,
  onDelete,
  onComment,
  onInspect,
  onRelation,
  onFit,
  onSelectAll,
}: {
  target: MenuTarget;
  node?: AppNode;
  edge?: AppEdge;
  readOnly: boolean;
  selectedCount: number;
  onAdd: (kind: NodeKind) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onComment: () => void;
  onInspect: () => void;
  onRelation: (r: Relation) => void;
  onFit: () => void;
  onSelectAll: () => void;
}) {
  if (!target) return null;
  return (
    <ContextMenuContent className="w-56">
      {target.kind === "pane" && (
        <>
          {!readOnly && (
            <>
              <ContextMenuLabel className="text-[12px] text-graphite">Add here</ContextMenuLabel>
              {NODE_ORDER.map((kind) => {
                const Icon = NODE_META[kind].icon;
                return (
                  <ContextMenuItem key={kind} onSelect={() => onAdd(kind)}>
                    <Icon />
                    {NODE_META[kind].label}
                    <ContextMenuShortcut>{NODE_META[kind].shortcut}</ContextMenuShortcut>
                  </ContextMenuItem>
                );
              })}
              <ContextMenuSeparator />
            </>
          )}
          <ContextMenuItem onSelect={onSelectAll}>
            Select all
            <ContextMenuShortcut>Ctrl A</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem onSelect={onFit}>
            Fit to view
            <ContextMenuShortcut>⇧1</ContextMenuShortcut>
          </ContextMenuItem>
        </>
      )}
      {target.kind === "node" && node && (
        <>
          <ContextMenuLabel className="truncate text-[12px] text-graphite">
            {selectedCount > 1 ? `${selectedCount} nodes` : nodeTitle(node.type as NodeKind, node.data)}
          </ContextMenuLabel>
          <ContextMenuItem onSelect={onInspect}>Edit properties</ContextMenuItem>
          <ContextMenuItem onSelect={onComment}>Comment</ContextMenuItem>
          {!readOnly && (
            <>
              <ContextMenuItem onSelect={onDuplicate}>
                Duplicate
                <ContextMenuShortcut>Ctrl D</ContextMenuShortcut>
              </ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuItem variant="destructive" onSelect={onDelete}>
                Delete
                <ContextMenuShortcut>Del</ContextMenuShortcut>
              </ContextMenuItem>
            </>
          )}
        </>
      )}
      {target.kind === "edge" && edge && (
        <>
          <ContextMenuLabel className="text-[12px] text-graphite">Connection</ContextMenuLabel>
          {!readOnly ? (
            <>
              <ContextMenuSub>
                <ContextMenuSubTrigger>Relationship</ContextMenuSubTrigger>
                <ContextMenuSubContent>
                  {RELATIONS.map((r) => (
                    <ContextMenuItem key={r} onSelect={() => onRelation(r)}>
                      {RELATION_LABELS[r]}
                      {edge.data?.relation === r && <ContextMenuShortcut>✓</ContextMenuShortcut>}
                    </ContextMenuItem>
                  ))}
                </ContextMenuSubContent>
              </ContextMenuSub>
              <ContextMenuSeparator />
              <ContextMenuItem variant="destructive" onSelect={onDelete}>
                Delete connection
              </ContextMenuItem>
            </>
          ) : (
            <ContextMenuItem onSelect={onInspect}>View details</ContextMenuItem>
          )}
        </>
      )}
    </ContextMenuContent>
  );
}
