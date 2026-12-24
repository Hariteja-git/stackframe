"use client";

import { Copy, MessageSquarePlus, Trash2, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { HTTP_METHODS, RELATIONS, RELATION_LABELS, type EdgeData, type NodeKind, type Relation } from "@stackframe/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { NODE_META, RELATION_STYLES } from "./node-meta";
import type { AppEdge, AppNode } from "./types";

const COMMIT_DELAY = 350;

/**
 * Local draft that commits after a pause or on blur. While a field is focused,
 * remote updates don't overwrite what the user is typing; once it blurs the
 * field follows the shared value again.
 */
function useDraft<T>(value: T, commit: (v: T) => void) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(value);

  useEffect(() => {
    latest.current = value;
    if (!focused.current) setDraft(value);
  }, [value]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const flush = (next: T) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (JSON.stringify(next) !== JSON.stringify(latest.current)) commit(next);
  };

  return {
    value: draft,
    onChange: (next: T) => {
      setDraft(next);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => flush(next), COMMIT_DELAY);
    },
    onFocus: () => {
      focused.current = true;
    },
    onBlur: () => {
      focused.current = false;
      flush(draft);
    },
  };
}

interface FieldProps {
  label: string;
  value: unknown;
  onCommit: (v: unknown) => void;
  readOnly: boolean;
  placeholder?: string;
  mono?: boolean;
  hint?: string;
}

function TextField({ label, value, onCommit, readOnly, placeholder, mono }: FieldProps) {
  const id = useId();
  const draft = useDraft(typeof value === "string" ? value : "", onCommit);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-[12px] text-graphite">
        {label}
      </Label>
      <Input
        id={id}
        value={draft.value}
        onChange={(e) => draft.onChange(e.target.value)}
        onFocus={draft.onFocus}
        onBlur={draft.onBlur}
        readOnly={readOnly}
        placeholder={placeholder}
        maxLength={200}
        className={cn("h-8 bg-surface text-[13px]", mono && "font-mono text-[12.5px]")}
      />
    </div>
  );
}

function AreaField({ label, value, onCommit, readOnly, placeholder, hint, rows = 3 }: FieldProps & { rows?: number }) {
  const id = useId();
  const draft = useDraft(typeof value === "string" ? value : "", onCommit);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-[12px] text-graphite">
        {label}
      </Label>
      <AutoTextarea
        id={id}
        value={draft.value}
        onChange={(e) => draft.onChange(e.target.value)}
        onFocus={draft.onFocus}
        onBlur={draft.onBlur}
        readOnly={readOnly}
        placeholder={placeholder}
        rows={rows}
        maxLength={10_000}
        className="min-h-0 bg-surface text-[13px] leading-relaxed"
      />
      {hint && <p className="text-[11px] text-pencil">{hint}</p>}
    </div>
  );
}

/** One item per line; stored as a string array. */
function ListField({ label, value, onCommit, readOnly, placeholder, mono }: FieldProps) {
  const id = useId();
  const items = Array.isArray(value) ? (value as string[]) : [];
  const draft = useDraft(items.join("\n"), (text) =>
    onCommit(
      text
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-[12px] text-graphite">
        {label}
      </Label>
      <AutoTextarea
        id={id}
        value={draft.value}
        onChange={(e) => draft.onChange(e.target.value)}
        onFocus={draft.onFocus}
        onBlur={draft.onBlur}
        readOnly={readOnly}
        placeholder={placeholder}
        rows={Math.min(8, Math.max(3, items.length + 1))}
        className={cn("min-h-0 bg-surface text-[13px] leading-relaxed", mono && "font-mono text-[12.5px]")}
      />
      <p className="text-[11px] text-pencil">One per line</p>
    </div>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  readOnly,
  render,
}: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
  readOnly: boolean;
  render?: (v: T) => React.ReactNode;
}) {
  return (
    <fieldset className="space-y-1.5" disabled={readOnly}>
      <legend className="mb-1.5 text-[12px] font-medium text-graphite">{label}</legend>
      <div className="flex flex-wrap gap-1">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className={cn(
              "rounded-[5px] border px-2 py-1 text-[12px] transition-colors disabled:cursor-not-allowed",
              value === option ? "border-ink bg-marker font-medium text-ink" : "border-rule bg-surface text-graphite hover:border-rule-strong hover:text-ink",
            )}
          >
            {render ? render(option) : option}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function NodeFields({ node, update, readOnly }: { node: AppNode; update: (patch: Record<string, unknown>) => void; readOnly: boolean }) {
  const d = node.data;
  const f = (key: string, label: string, extra: Partial<FieldProps> = {}) => ({
    label,
    value: d[key],
    onCommit: (v: unknown) => update({ [key]: v }),
    readOnly,
    ...extra,
  });
  switch (node.type as NodeKind) {
    case "service":
      return (
        <>
          <TextField {...f("name", "Name")} />
          <AreaField {...f("description", "Description", { placeholder: "What does this service do?" })} />
          <TextField {...f("technology", "Technology", { placeholder: "NestJS, Go, Rails…", mono: true })} />
          <TextField {...f("owner", "Owner", { placeholder: "Team or person" })} />
          <ListField {...f("responsibilities", "Responsibilities", { placeholder: "Validate orders\nReserve stock" })} />
        </>
      );
    case "database":
      return (
        <>
          <TextField {...f("name", "Name")} />
          <TextField {...f("engine", "Database type", { placeholder: "PostgreSQL, MongoDB, Redis…", mono: true })} />
          <ListField {...f("tables", "Tables or collections", { placeholder: "orders\norder_items", mono: true })} />
          <AreaField {...f("relationships", "Relationships", { placeholder: "order_items.order_id → orders.id" })} />
        </>
      );
    case "api":
      return (
        <>
          <Segmented
            label="HTTP method"
            value={(d.method as (typeof HTTP_METHODS)[number]) ?? "GET"}
            options={HTTP_METHODS}
            onChange={(method) => update({ method })}
            readOnly={readOnly}
          />
          <TextField {...f("path", "Endpoint", { placeholder: "/orders/:id", mono: true })} />
          <AreaField {...f("request", "Request", { placeholder: "Body, params and auth" })} />
          <AreaField {...f("response", "Response", { placeholder: "Status codes and payload" })} />
        </>
      );
    case "queue":
      return (
        <>
          <TextField {...f("name", "Name")} />
          <TextField {...f("broker", "Broker type", { placeholder: "Kafka, SQS, RabbitMQ…", mono: true })} />
          <TextField {...f("producer", "Producer")} />
          <TextField {...f("consumer", "Consumer")} />
        </>
      );
    case "external":
      return (
        <>
          <TextField {...f("provider", "Provider")} />
          <AreaField {...f("purpose", "Purpose")} />
          <AreaField {...f("notes", "Integration notes", { placeholder: "Webhooks, rate limits, credentials owner…" })} />
        </>
      );
    case "client":
      return (
        <>
          <TextField {...f("name", "Name")} />
          <TextField {...f("platform", "Platform", { placeholder: "Web, iOS, Android, CLI…" })} />
          <ListField {...f("responsibilities", "Responsibilities")} />
        </>
      );
    case "decision":
      return (
        <>
          <TextField {...f("title", "Title")} />
          <AreaField {...f("context", "Context", { placeholder: "What forces this decision?" })} />
          <ListField {...f("alternatives", "Alternatives")} />
          <TextField {...f("chosen", "Chosen solution")} />
          <AreaField {...f("reasoning", "Reasoning")} />
        </>
      );
    case "note":
      return (
        <>
          <AreaField
            {...f("body", "Note", {
              hint: "Supports **bold**, _italic_, `code`, [links](https://…) and - lists.",
            })}
            rows={8}
          />
          <ListField {...f("references", "References", { placeholder: "https://…" })} />
        </>
      );
  }
}

interface NodeInspectorProps {
  node: AppNode;
  readOnly: boolean;
  onUpdate: (patch: Record<string, unknown>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onComment: () => void;
  onClose: () => void;
}

export function NodeInspector({ node, readOnly, onUpdate, onDuplicate, onDelete, onComment, onClose }: NodeInspectorProps) {
  const meta = NODE_META[node.type as NodeKind];
  const Icon = meta.icon;
  return (
    <div className="flex h-full flex-col" data-testid="inspector">
      <header className="flex items-center gap-2 border-b border-rule px-4 py-3">
        <Icon className="size-4 text-graphite" strokeWidth={1.75} />
        <h2 className="flex-1 font-sans text-[13px] font-semibold text-ink">{meta.label}</h2>
        <InspectorAction label="Comment on this node" onClick={onComment} icon={MessageSquarePlus} />
        {!readOnly && <InspectorAction label="Duplicate (Ctrl+D)" onClick={onDuplicate} icon={Copy} />}
        {!readOnly && <InspectorAction label="Delete (Del)" onClick={onDelete} icon={Trash2} destructive />}
        <InspectorAction label="Close inspector" onClick={onClose} icon={X} />
      </header>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {readOnly && (
          <p className="rounded-[6px] border border-rule bg-paper px-3 py-2 text-[12px] text-graphite">
            You have view access. Ask an editor if you need to change this.
          </p>
        )}
        <NodeFields key={node.id} node={node} update={onUpdate} readOnly={readOnly} />
      </div>
    </div>
  );
}

function InspectorAction({
  label,
  onClick,
  icon: Icon,
  destructive,
}: {
  label: string;
  onClick: () => void;
  icon: typeof X;
  destructive?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onClick}
          aria-label={label}
          className={cn("text-graphite", destructive && "hover:bg-destructive/10 hover:text-destructive")}
        >
          <Icon className="size-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function EdgeInspector({
  edge,
  readOnly,
  onUpdate,
  onDelete,
  onClose,
  sourceName,
  targetName,
}: {
  edge: AppEdge;
  readOnly: boolean;
  onUpdate: (patch: Partial<EdgeData>) => void;
  onDelete: () => void;
  onClose: () => void;
  sourceName: string;
  targetName: string;
}) {
  const relation = edge.data?.relation ?? "calls";
  return (
    <div className="flex h-full flex-col" data-testid="edge-inspector">
      <header className="flex items-center gap-2 border-b border-rule px-4 py-3">
        <h2 className="flex-1 font-sans text-[13px] font-semibold text-ink">Connection</h2>
        {!readOnly && <InspectorAction label="Delete connection" onClick={onDelete} icon={Trash2} destructive />}
        <InspectorAction label="Close inspector" onClick={onClose} icon={X} />
      </header>
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <p className="text-[13px] leading-relaxed text-ink">
          <span className="font-semibold">{sourceName}</span>{" "}
          <span className="text-graphite">{RELATION_LABELS[relation].toLowerCase()}</span>{" "}
          <span className="font-semibold">{targetName}</span>
        </p>
        <fieldset className="space-y-1" disabled={readOnly}>
          <legend className="mb-1.5 text-[12px] font-medium text-graphite">Relationship</legend>
          {RELATIONS.map((r: Relation) => {
            const s = RELATION_STYLES[r];
            return (
              <button
                key={r}
                type="button"
                aria-pressed={relation === r}
                onClick={() => onUpdate({ relation: r })}
                className={cn(
                  "flex w-full items-center gap-3 rounded-[6px] border px-2.5 py-1.5 text-left text-[13px] transition-colors disabled:cursor-not-allowed",
                  relation === r ? "border-ink bg-marker-soft text-ink" : "border-transparent text-graphite hover:bg-paper hover:text-ink",
                )}
              >
                <svg width="36" height="8" aria-hidden className="shrink-0">
                  <line x1="1" y1="4" x2="35" y2="4" stroke={s.color} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinecap="round" />
                </svg>
                {RELATION_LABELS[r]}
              </button>
            );
          })}
        </fieldset>
        <TextField
          label="Label"
          value={edge.data?.label ?? ""}
          onCommit={(v) => onUpdate({ label: String(v) })}
          readOnly={readOnly}
          placeholder="Optional, e.g. gRPC, nightly batch"
        />
      </div>
    </div>
  );
}
