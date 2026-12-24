"use client";

import { Handle, NodeResizer, Position, type NodeProps, type NodeTypes } from "@xyflow/react";
import { MessageSquare } from "lucide-react";
import { memo, type CSSProperties, type ReactNode } from "react";
import type {
  ApiData,
  ClientData,
  DatabaseData,
  DecisionData,
  ExternalData,
  NodeKind,
  NoteData,
  QueueData,
  ServiceData,
} from "@stackframe/shared";
import { cn } from "@/lib/utils";
import { useCanvasContext } from "./canvas-context";
import { Markdown } from "./markdown";
import { METHOD_STYLES, NODE_META } from "./node-meta";
import type { AppNode } from "./types";

const HANDLES: { id: string; position: Position }[] = [
  { id: "t", position: Position.Top },
  { id: "r", position: Position.Right },
  { id: "b", position: Position.Bottom },
  { id: "l", position: Position.Left },
];

const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

interface ShellProps {
  id: string;
  kind: NodeKind;
  selected: boolean;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  resizable?: { minWidth: number; minHeight: number };
}

/** Shared chrome for every node: handles, selection, collaborator rings, comment badge, search highlight. */
function NodeShell({ id, kind, selected, children, className, style, resizable }: ShellProps) {
  const { readOnly, commentCounts, remoteSelections, highlighted, openComments } = useCanvasContext();
  const others = remoteSelections[id] ?? [];
  const comments = commentCounts[id] ?? 0;
  const ring = others[0];

  return (
    <div
      className={cn("group/node relative h-full w-full", highlighted.has(id) && "rounded-[10px] ring-4 ring-marker/80")}
      data-node-kind={kind}
      data-testid={`node-${kind}`}
    >
      {resizable && !readOnly && (
        <NodeResizer
          isVisible={selected}
          minWidth={resizable.minWidth}
          minHeight={resizable.minHeight}
          lineClassName="!border-marker-deep"
          handleClassName="!size-2.5 !rounded-[2px] !border-ink !bg-marker"
        />
      )}
      <div
        className={cn("relative h-full w-full transition-shadow duration-150", className)}
        style={{
          ...style,
          ...(selected
            ? { boxShadow: "0 0 0 2px var(--ink), 0 0 0 6px color-mix(in oklab, var(--marker) 75%, transparent), var(--shadow-float)" }
            : ring
              ? { boxShadow: `0 0 0 2px ${ring.color}, var(--shadow-lift)` }
              : undefined),
        }}
      >
        {children}
      </div>
      {ring && !selected && (
        <span
          className="pointer-events-none absolute -top-5 left-0 max-w-full truncate rounded-[3px] px-1.5 py-px text-[10px] font-medium leading-4 text-white"
          style={{ background: ring.color }}
        >
          {others.map((o) => o.name.split(" ")[0]).join(", ")}
        </span>
      )}
      {comments > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openComments?.(id);
          }}
          className="nodrag absolute -top-2.5 -right-2.5 flex h-5 min-w-5 items-center gap-0.5 rounded-full border border-ink bg-marker px-1.5 text-[10px] font-semibold text-ink shadow-sm"
          aria-label={`${comments} open comment${comments === 1 ? "" : "s"}`}
        >
          <MessageSquare className="size-2.5" strokeWidth={2.5} />
          {comments}
        </button>
      )}
      {HANDLES.map((h) => (
        <Handle key={h.id} id={h.id} type="source" position={h.position} isConnectable={!readOnly} />
      ))}
    </div>
  );
}

function KindTag({ kind, className }: { kind: NodeKind; className?: string }) {
  const meta = NODE_META[kind];
  const Icon = meta.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[10.5px] font-medium text-graphite", className)}>
      <Icon className="size-3" strokeWidth={2} />
      {meta.label}
    </span>
  );
}

function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("code-value inline-flex max-w-full items-center truncate rounded-[4px] border border-rule bg-paper px-1.5 py-px text-[11px] text-ink", className)}>
      {children}
    </span>
  );
}

function Clamp({ items, max = 3, mono = false }: { items: string[]; max?: number; mono?: boolean }) {
  if (!items.length) return null;
  const shown = items.slice(0, max);
  return (
    <ul className={cn("space-y-0.5 text-[11.5px] leading-snug text-graphite", mono && "code-value text-[11px]")}>
      {shown.map((item, i) => (
        <li key={i} className="flex gap-1.5">
          <span aria-hidden className="mt-[0.55em] size-1 shrink-0 rounded-full bg-pencil" />
          <span className="min-w-0 truncate">{item}</span>
        </li>
      ))}
      {items.length > max && <li className="pl-2.5 text-pencil">+{items.length - max} more</li>}
    </ul>
  );
}

const card = "rounded-[8px] border border-ink/15 bg-surface shadow-[var(--shadow-lift)]";

// ── Service ──────────────────────────────────────────────────────────────────
export const ServiceNode = memo(function ServiceNode({ id, data, selected }: NodeProps<AppNode>) {
  const d = data as Partial<ServiceData>;
  const Icon = NODE_META.service.icon;
  return (
    <NodeShell id={id} kind="service" selected={selected} resizable={{ minWidth: 220, minHeight: 96 }} className={cn(card, "min-w-[240px]")}>
      <div className="flex items-start gap-2.5 border-b border-rule px-3 py-2.5">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-[6px] bg-ink text-white">
          <Icon className="size-4" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[15px] font-semibold leading-tight text-ink">{str(d.name, "Untitled service")}</p>
          <KindTag kind="service" />
        </div>
      </div>
      <div className="space-y-2 px-3 py-2.5">
        {(d.technology || d.owner) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {d.technology && <Chip>{d.technology}</Chip>}
            {d.owner && <span className="text-[11px] text-graphite">Owned by {d.owner}</span>}
          </div>
        )}
        {d.description && <p className="line-clamp-2 text-[12px] leading-snug text-graphite">{d.description}</p>}
        <Clamp items={list(d.responsibilities)} />
        {!d.technology && !d.description && !list(d.responsibilities).length && (
          <p className="text-[11.5px] text-pencil">Add technology and responsibilities in the inspector.</p>
        )}
      </div>
    </NodeShell>
  );
});

// ── Database ─────────────────────────────────────────────────────────────────
export const DatabaseNode = memo(function DatabaseNode({ id, data, selected }: NodeProps<AppNode>) {
  const d = data as Partial<DatabaseData>;
  const tables = list(d.tables);
  return (
    <NodeShell id={id} kind="database" selected={selected} className="w-[220px]">
      {/* The cylinder: an elliptical cap over a straight-sided body. */}
      <div className="relative">
        <svg viewBox="0 0 220 22" className="block h-[22px] w-full" aria-hidden>
          <ellipse cx="110" cy="11" rx="109" ry="10" fill="var(--paper-deep)" stroke="rgb(22 24 29 / 0.3)" strokeWidth="1" />
        </svg>
        <div className="-mt-[11px] rounded-b-[14px] border-x border-b border-ink/30 bg-surface px-3 pt-4 pb-3 shadow-[var(--shadow-lift)]">
          <p className="truncate font-display text-[15px] font-semibold leading-tight text-ink">{str(d.name, "Untitled database")}</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <KindTag kind="database" />
            {d.engine && <Chip>{d.engine}</Chip>}
          </div>
          {tables.length > 0 && (
            <div className="mt-2.5 border-t border-dashed border-rule pt-2">
              <Clamp items={tables} max={4} mono />
            </div>
          )}
        </div>
      </div>
    </NodeShell>
  );
});

// ── API endpoint ─────────────────────────────────────────────────────────────
export const ApiNode = memo(function ApiNode({ id, data, selected }: NodeProps<AppNode>) {
  const d = data as Partial<ApiData>;
  const method = str(d.method, "GET");
  return (
    <NodeShell id={id} kind="api" selected={selected} className={cn(card, "w-[260px] rounded-[22px]")}>
      <div className="flex items-center gap-2 py-2 pr-3.5 pl-2">
        <span className={cn("code-value rounded-full px-2 py-0.5 text-[11px] font-medium", METHOD_STYLES[method] ?? METHOD_STYLES.GET)}>{method}</span>
        <span className="code-value min-w-0 flex-1 truncate text-[12.5px] text-ink">{str(d.path, "/")}</span>
      </div>
      {(d.request || d.response) && (
        <div className="space-y-1 border-t border-rule px-3.5 pt-1.5 pb-2.5 text-[11.5px] leading-snug text-graphite">
          {d.request && (
            <p className="line-clamp-2">
              <span className="text-pencil">Request · </span>
              {d.request}
            </p>
          )}
          {d.response && (
            <p className="line-clamp-2">
              <span className="text-pencil">Response · </span>
              {d.response}
            </p>
          )}
        </div>
      )}
    </NodeShell>
  );
});

// ── Message queue ────────────────────────────────────────────────────────────
export const QueueNode = memo(function QueueNode({ id, data, selected }: NodeProps<AppNode>) {
  const d = data as Partial<QueueData>;
  return (
    <NodeShell id={id} kind="queue" selected={selected} className={cn(card, "flex w-[250px] overflow-hidden")}>
      {/* A stack of messages, oldest at the bottom. */}
      <div className="flex w-7 shrink-0 flex-col justify-center gap-[3px] border-r border-rule bg-paper px-1.5" aria-hidden>
        {[0.35, 0.55, 0.75, 1].map((o) => (
          <span key={o} className="h-[5px] rounded-[1.5px] bg-rel-publishes" style={{ opacity: o }} />
        ))}
      </div>
      <div className="min-w-0 flex-1 px-3 py-2.5">
        <p className="truncate font-display text-[15px] font-semibold leading-tight text-ink">{str(d.name, "Untitled queue")}</p>
        <div className="mt-1 flex items-center justify-between gap-2">
          <KindTag kind="queue" />
          {d.broker && <Chip>{d.broker}</Chip>}
        </div>
        {(d.producer || d.consumer) && (
          <p className="mt-2 flex items-center gap-1.5 truncate text-[11.5px] text-graphite">
            <span className="truncate">{d.producer || "?"}</span>
            <span aria-hidden className="text-pencil">→</span>
            <span className="truncate">{d.consumer || "?"}</span>
          </p>
        )}
      </div>
    </NodeShell>
  );
});

// ── External service ─────────────────────────────────────────────────────────
export const ExternalNode = memo(function ExternalNode({ id, data, selected }: NodeProps<AppNode>) {
  const d = data as Partial<ExternalData>;
  const Icon = NODE_META.external.icon;
  return (
    <NodeShell
      id={id}
      kind="external"
      selected={selected}
      className="w-[230px] rounded-[8px] border-[1.5px] border-dashed border-ink/40 bg-surface/80 px-3 py-2.5 backdrop-blur-[1px]"
    >
      <div className="flex items-center gap-2">
        <Icon className="size-4 shrink-0 text-graphite" strokeWidth={1.75} />
        <p className="min-w-0 truncate font-display text-[15px] font-semibold leading-tight text-ink">{str(d.provider, "External service")}</p>
      </div>
      <KindTag kind="external" className="mt-0.5" />
      {d.purpose && <p className="mt-1.5 line-clamp-2 text-[12px] leading-snug text-graphite">{d.purpose}</p>}
    </NodeShell>
  );
});

// ── Client application ───────────────────────────────────────────────────────
export const ClientNode = memo(function ClientNode({ id, data, selected }: NodeProps<AppNode>) {
  const d = data as Partial<ClientData>;
  return (
    <NodeShell id={id} kind="client" selected={selected} className={cn(card, "w-[230px] overflow-hidden")}>
      {/* Device frame: a title strip holding the platform. */}
      <div className="flex h-6 items-center justify-between border-b border-rule bg-paper px-2.5">
        <span className="h-1.5 w-8 rounded-full bg-rule-strong" aria-hidden />
        <span className="text-[10.5px] font-medium text-graphite">{str(d.platform, "Client")}</span>
      </div>
      <div className="space-y-1.5 px-3 py-2.5">
        <p className="truncate font-display text-[15px] font-semibold leading-tight text-ink">{str(d.name, "Untitled client")}</p>
        <KindTag kind="client" />
        <Clamp items={list(d.responsibilities)} />
      </div>
    </NodeShell>
  );
});

// ── Technical decision ───────────────────────────────────────────────────────
export const DecisionNode = memo(function DecisionNode({ id, data, selected }: NodeProps<AppNode>) {
  const d = data as Partial<DecisionData>;
  const alternatives = list(d.alternatives);
  return (
    <NodeShell
      id={id}
      kind="decision"
      selected={selected}
      resizable={{ minWidth: 220, minHeight: 110 }}
      className="min-w-[250px] rounded-[8px] shadow-[var(--shadow-lift)]"
    >
      {/* Folded corner: the sheet is clipped, the fold sits in the gap. */}
      <span
        aria-hidden
        className="absolute inset-0 rounded-[8px] bg-ink/25 [clip-path:polygon(0_0,calc(100%-18px)_0,100%_18px,100%_100%,0_100%)]"
      />
      <span
        aria-hidden
        className="absolute inset-px rounded-[7px] bg-marker-soft [clip-path:polygon(0_0,calc(100%-17.6px)_0,100%_17.6px,100%_100%,0_100%)]"
      />
      <span aria-hidden className="absolute top-0 right-0 size-[18px] bg-marker [clip-path:polygon(0_0,0_100%,100%_100%)]" />
      <div className="relative px-3.5 py-3">
        <KindTag kind="decision" />
        <p className="mt-1 line-clamp-2 font-display text-[15px] font-semibold leading-tight text-ink">{str(d.title, "Open decision")}</p>
        {d.chosen ? (
          <p className="mt-2 text-[12px] leading-snug text-ink">
            <span className="font-semibold">Chose </span>
            {d.chosen}
          </p>
        ) : (
          <p className="mt-2 text-[12px] text-graphite">Undecided{alternatives.length ? ` · ${alternatives.length} options` : ""}</p>
        )}
        {d.chosen && alternatives.length > 0 && (
          <p className="mt-1 truncate text-[11px] text-graphite">Over {alternatives.filter((a) => a !== d.chosen).join(", ")}</p>
        )}
      </div>
    </NodeShell>
  );
});

// ── Note ─────────────────────────────────────────────────────────────────────
export const NoteNode = memo(function NoteNode({ id, data, selected }: NodeProps<AppNode>) {
  const d = data as Partial<NoteData>;
  const refs = list(d.references);
  return (
    <NodeShell
      id={id}
      kind="note"
      selected={selected}
      resizable={{ minWidth: 180, minHeight: 80 }}
      className="min-h-[90px] w-full min-w-[220px] overflow-hidden rounded-[4px] border border-ink/15 bg-surface shadow-[var(--shadow-lift)]"
      style={{
        backgroundImage: "repeating-linear-gradient(to bottom, transparent 0 21px, rgb(47 111 235 / 0.09) 21px 22px)",
        backgroundPosition: "0 10px",
      }}
    >
      <div className="h-full overflow-hidden px-3.5 py-2.5 text-[12.5px] leading-[22px] text-ink">
        {d.body ? <Markdown source={d.body} className="space-y-0" /> : <p className="text-pencil">Empty note</p>}
        {refs.length > 0 && (
          <p className="mt-1 truncate text-[11px] text-graphite">
            {refs.length} reference{refs.length === 1 ? "" : "s"}
          </p>
        )}
      </div>
    </NodeShell>
  );
});

export const nodeTypes: NodeTypes = {
  service: ServiceNode,
  database: DatabaseNode,
  api: ApiNode,
  queue: QueueNode,
  external: ExternalNode,
  client: ClientNode,
  decision: DecisionNode,
  note: NoteNode,
};
