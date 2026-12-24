"use client";

import {
  addEdge,
  Background,
  BackgroundVariant,
  ConnectionMode,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  type Connection,
} from "@xyflow/react";
import { useCallback, useMemo, useState } from "react";
import type { BoardDocument } from "@stackframe/shared";
import { defaultRelation, newId, toFlowEdges, toFlowNodes } from "./board-flow";
import { CanvasContext, type CanvasContextValue } from "./canvas-context";
import { nodeTypes } from "./nodes";
import { edgeTypes } from "./relation-edge";
import { ZoomControls } from "./toolbar";
import type { AppEdge, AppNode } from "./types";

/**
 * A canvas that is not connected to a board. `mode="view"` is the read-only
 * share page; `mode="play"` lets visitors drag and connect nodes in memory
 * (the landing page demo). Nothing here is saved anywhere.
 */
export function StaticCanvas({
  document,
  mode,
  showControls = true,
  fitPadding = 0.2,
  ariaLabel,
}: {
  document: BoardDocument;
  mode: "view" | "play";
  showControls?: boolean;
  fitPadding?: number;
  ariaLabel: string;
}) {
  return (
    <ReactFlowProvider>
      <Inner document={document} mode={mode} showControls={showControls} fitPadding={fitPadding} ariaLabel={ariaLabel} />
    </ReactFlowProvider>
  );
}

function Inner({
  document,
  mode,
  showControls,
  fitPadding,
  ariaLabel,
}: {
  document: BoardDocument;
  mode: "view" | "play";
  showControls: boolean;
  fitPadding: number;
  ariaLabel: string;
}) {
  const [nodes, , onNodesChange] = useNodesState<AppNode>(toFlowNodes(document));
  const [edges, setEdges, onEdgesChange] = useEdgesState<AppEdge>(toFlowEdges(document));
  const [minimap, setMinimap] = useState(false);
  const play = mode === "play";

  const context = useMemo<CanvasContextValue>(
    () => ({ readOnly: !play, commentCounts: {}, remoteSelections: {}, highlighted: new Set() }),
    [play],
  );

  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.source || !c.target || c.source === c.target) return;
      const kind = (id: string) => nodes.find((n) => n.id === id)?.type;
      setEdges((eds) =>
        addEdge<AppEdge>(
          { ...c, id: newId("e"), type: "relation", data: { relation: defaultRelation(kind(c.source), kind(c.target)), label: "" } },
          eds,
        ),
      );
    },
    [nodes, setEdges],
  );

  return (
    <CanvasContext.Provider value={context}>
      <ReactFlow<AppNode, AppEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={play ? onEdgesChange : undefined}
        onConnect={play ? onConnect : undefined}
        connectionMode={ConnectionMode.Loose}
        nodesDraggable={play}
        nodesConnectable={play}
        elementsSelectable={play}
        deleteKeyCode={null}
        fitView
        fitViewOptions={{ padding: fitPadding, maxZoom: 1 }}
        minZoom={0.2}
        maxZoom={2}
        panOnScroll={!play}
        panOnDrag={!play}
        zoomOnScroll={false}
        zoomOnPinch={!play}
        zoomOnDoubleClick={!play}
        preventScrolling={!play}
        aria-label={ariaLabel}
      >
        <Background id="minor" variant={BackgroundVariant.Lines} gap={8} lineWidth={0.5} color="rgb(22 24 29 / 0.045)" />
        <Background id="major" variant={BackgroundVariant.Lines} gap={40} lineWidth={0.75} color="rgb(22 24 29 / 0.07)" />
        {showControls && minimap && <MiniMap position="bottom-right" className="!bottom-16" pannable zoomable ariaLabel="Minimap" />}
        {showControls && (
          <div className="pointer-events-none absolute right-4 bottom-4 z-10">
            <ZoomControls minimap={minimap} onMinimap={() => setMinimap((m) => !m)} />
          </div>
        )}
      </ReactFlow>
    </CanvasContext.Provider>
  );
}
