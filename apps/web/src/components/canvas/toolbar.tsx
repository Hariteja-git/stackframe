"use client";

import { useReactFlow, useStore } from "@xyflow/react";
import { Hand, Map as MapIcon, Maximize, Minus, MousePointer2, Plus, Redo2, Search, Undo2 } from "lucide-react";
import type { NodeKind } from "@stackframe/shared";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { NODE_META, NODE_ORDER } from "./node-meta";

export type Tool = "select" | "pan";

export const NODE_DRAG_MIME = "application/x-stackframe-node";

function ToolButton({
  label,
  shortcut,
  active,
  disabled,
  onClick,
  children,
  draggableKind,
  testId,
}: {
  label: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  draggableKind?: NodeKind;
  testId?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-pressed={active}
          disabled={disabled}
          onClick={onClick}
          data-testid={testId}
          draggable={Boolean(draggableKind)}
          onDragStart={(e) => {
            if (!draggableKind) return;
            e.dataTransfer.setData(NODE_DRAG_MIME, draggableKind);
            e.dataTransfer.effectAllowed = "copy";
          }}
          className={cn(
            "flex size-9 items-center justify-center rounded-[7px] text-graphite transition-colors",
            "hover:bg-paper-deep hover:text-ink disabled:pointer-events-none disabled:opacity-35",
            active && "bg-ink text-white hover:bg-ink hover:text-white",
          )}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="flex items-center gap-2">
        {label}
        {shortcut && <Kbd>{shortcut}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
}

interface ToolbarProps {
  tool: Tool;
  onTool: (t: Tool) => void;
  onAdd: (kind: NodeKind) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onSearch: () => void;
  readOnly: boolean;
}

/** The floating instrument tray: tools, the node palette, history and search. */
export function CanvasToolbar({ tool, onTool, onAdd, onUndo, onRedo, canUndo, canRedo, onSearch, readOnly }: ToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Canvas tools"
      className="pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[11px] border border-ink/10 bg-surface p-1 shadow-[var(--shadow-float)] [scrollbar-width:none] [&>*]:shrink-0"
    >
      <ToolButton label="Select" shortcut="V" active={tool === "select"} onClick={() => onTool("select")}>
        <MousePointer2 className="size-[18px]" strokeWidth={1.75} />
      </ToolButton>
      <ToolButton label="Pan" shortcut="H" active={tool === "pan"} onClick={() => onTool("pan")}>
        <Hand className="size-[18px]" strokeWidth={1.75} />
      </ToolButton>
      {!readOnly && (
        <>
          <span className="mx-1 h-6 w-px bg-rule" aria-hidden />
          {NODE_ORDER.map((kind) => {
            const meta = NODE_META[kind];
            const Icon = meta.icon;
            return (
              <ToolButton
                key={kind}
                label={`Add ${meta.label.toLowerCase()}`}
                shortcut={meta.shortcut}
                onClick={() => onAdd(kind)}
                draggableKind={kind}
                testId={`add-${kind}`}
              >
                <Icon className="size-[18px]" strokeWidth={1.75} />
              </ToolButton>
            );
          })}
          <span className="mx-1 h-6 w-px bg-rule" aria-hidden />
          <ToolButton label="Undo" shortcut="Ctrl Z" onClick={onUndo} disabled={!canUndo} testId="undo">
            <Undo2 className="size-[18px]" strokeWidth={1.75} />
          </ToolButton>
          <ToolButton label="Redo" shortcut="Ctrl ⇧ Z" onClick={onRedo} disabled={!canRedo} testId="redo">
            <Redo2 className="size-[18px]" strokeWidth={1.75} />
          </ToolButton>
        </>
      )}
      <span className="mx-1 h-6 w-px bg-rule" aria-hidden />
      <ToolButton label="Find on board" shortcut="Ctrl K" onClick={onSearch} testId="search">
        <Search className="size-[18px]" strokeWidth={1.75} />
      </ToolButton>
    </div>
  );
}

/** Zoom readout and controls; the minimap toggles from here so it isn't always on screen. */
export function ZoomControls({ minimap, onMinimap }: { minimap: boolean; onMinimap: () => void }) {
  const { zoomIn, zoomOut, fitView, zoomTo } = useReactFlow();
  const zoom = useStore((s) => s.transform[2]);
  return (
    <div className="pointer-events-auto flex items-center gap-0.5 rounded-[10px] border border-ink/10 bg-surface p-1 shadow-[var(--shadow-lift)]">
      <ToolButton label="Zoom out" shortcut="−" onClick={() => zoomOut({ duration: 160 })}>
        <Minus className="size-4" />
      </ToolButton>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => zoomTo(1, { duration: 200 })}
            className="h-9 w-12 rounded-[7px] font-mono text-[12px] text-graphite tabular-nums hover:bg-paper-deep hover:text-ink"
            aria-label="Reset zoom to 100%"
          >
            {Math.round(zoom * 100)}%
          </button>
        </TooltipTrigger>
        <TooltipContent side="top">Reset to 100%</TooltipContent>
      </Tooltip>
      <ToolButton label="Zoom in" shortcut="+" onClick={() => zoomIn({ duration: 160 })}>
        <Plus className="size-4" />
      </ToolButton>
      <ToolButton label="Fit to view" shortcut="⇧ 1" onClick={() => fitView({ duration: 260, padding: 0.2 })}>
        <Maximize className="size-4" />
      </ToolButton>
      <ToolButton label={minimap ? "Hide minimap" : "Show minimap"} shortcut="M" active={minimap} onClick={onMinimap}>
        <MapIcon className="size-4" />
      </ToolButton>
    </div>
  );
}
