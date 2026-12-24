"use client";

import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type EdgeProps, type EdgeTypes } from "@xyflow/react";
import { memo } from "react";
import { RELATION_LABELS, type Relation } from "@stackframe/shared";
import { cn } from "@/lib/utils";
import { RELATION_STYLES } from "./node-meta";
import type { AppEdge } from "./types";

export const RelationEdge = memo(function RelationEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<AppEdge>) {
  const relation: Relation = data?.relation ?? "calls";
  const style = RELATION_STYLES[relation];
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 14,
    offset: 22,
  });
  const markerId = `sf-arrow-${id}`;
  const label = data?.label?.trim() || RELATION_LABELS[relation].toLowerCase();

  return (
    <>
      {/* Each edge owns its marker so exports (which clone the viewport) keep arrowheads. */}
      <defs>
        <marker id={markerId} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          {style.openArrow ? (
            <path d="M 1 1 L 9 5 L 1 9" fill="none" stroke={style.color} strokeWidth="1.6" strokeLinejoin="round" />
          ) : (
            <path d="M 0 0.5 L 10 5 L 0 9.5 z" fill={style.color} />
          )}
        </marker>
      </defs>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={`url(#${markerId})`}
        interactionWidth={18}
        className={cn(style.animated && "edge-animated")}
        style={{
          stroke: style.color,
          strokeWidth: selected ? style.width + 0.8 : style.width,
          strokeDasharray: style.dash,
        }}
      />
      <EdgeLabelRenderer>
        <div
          className={cn(
            "nodrag nopan pointer-events-auto absolute flex items-center gap-1 rounded-[4px] border bg-surface px-1.5 py-px text-[10.5px] leading-4 font-medium whitespace-nowrap text-graphite",
            selected ? "border-ink text-ink shadow-[0_0_0_3px_var(--marker)]" : "border-rule",
          )}
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          data-testid={`edge-label-${id}`}
        >
          <span aria-hidden className="size-1.5 rounded-full" style={{ background: style.color }} />
          {label}
        </div>
      </EdgeLabelRenderer>
    </>
  );
});

export const edgeTypes: EdgeTypes = { relation: RelationEdge };
