"use client";

import { ArrowLeft, Crosshair, Link2, Plus, Trash2, X } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import {
  DECISION_STATUSES,
  nodeTitle,
  type DecisionStatus,
  type DecisionSummary,
  type NodeKind,
  type UpdateDecisionInput,
} from "@stackframe/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { EmptyState, ErrorState, formatDate, timeAgo, UserAvatar } from "@/components/common";
import { useDecisionMutations, useDecisions } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { AppNode } from "../types";

const STATUS_LABEL: Record<DecisionStatus, string> = {
  PROPOSED: "Proposed",
  ACCEPTED: "Accepted",
  SUPERSEDED: "Superseded",
  REJECTED: "Rejected",
};

const STATUS_STYLE: Record<DecisionStatus, string> = {
  PROPOSED: "border-marker-deep/50 bg-marker-soft text-ink",
  ACCEPTED: "border-success/40 bg-[#ddf4ea] text-[#0a6e52]",
  SUPERSEDED: "border-rule-strong bg-paper-deep text-graphite",
  REJECTED: "border-destructive/30 bg-destructive/5 text-destructive",
};

export function StatusBadge({ status }: { status: DecisionStatus }) {
  return <span className={cn("rounded-[4px] border px-1.5 py-px text-[11px] font-medium", STATUS_STYLE[status])}>{STATUS_LABEL[status]}</span>;
}

export function DecisionsPanel({
  boardId,
  nodes,
  canEdit,
  selectedNodeId,
  onLocate,
}: {
  boardId: string;
  nodes: AppNode[];
  canEdit: boolean;
  selectedNodeId: string | null;
  onLocate: (nodeId: string) => void;
}) {
  const decisions = useDecisions(boardId);
  const { create } = useDecisionMutations(boardId);
  const [openId, setOpenId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const open = decisions.data?.find((d) => d.id === openId);

  if (open) {
    return (
      <DecisionEditor
        key={open.id}
        decision={open}
        boardId={boardId}
        nodes={nodes}
        canEdit={canEdit}
        selectedNodeId={selectedNodeId}
        onLocate={onLocate}
        onBack={() => setOpenId(null)}
      />
    );
  }

  const add = async () => {
    const t = title.trim();
    if (!t) return;
    try {
      const created = await create.mutateAsync({ title: t, linkedNodeIds: selectedNodeId ? [selectedNodeId] : [] });
      setTitle("");
      setOpenId(created.id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't record the decision.");
    }
  };

  return (
    <div className="flex h-full flex-col" data-testid="decisions-panel">
      <header className="space-y-3 border-b border-rule px-4 py-3">
        <h2 className="font-sans text-[13px] font-semibold text-ink">Decision records</h2>
        {canEdit && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs deciding?"
              aria-label="Decision title"
              maxLength={140}
              className="h-8 bg-surface text-[13px]"
            />
            <Button type="submit" size="sm" className="h-8" disabled={!title.trim() || create.isPending}>
              <Plus />
              Record
            </Button>
          </form>
        )}
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {decisions.isLoading && <Skeleton className="h-16" />}
        {decisions.error && <ErrorState error={decisions.error} onRetry={() => decisions.refetch()} />}
        {decisions.data?.length === 0 && (
          <EmptyState title="No decisions recorded">
            Write down the question, the options you weighed and why you chose one. Link it to the nodes it affects so
            the reasoning stays next to the architecture.
          </EmptyState>
        )}
        {decisions.data?.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => setOpenId(d.id)}
            className="block w-full rounded-[8px] border border-rule bg-surface px-3 py-2.5 text-left transition-colors hover:border-rule-strong"
            data-testid="decision-item"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-[13.5px] font-medium text-ink">{d.title}</p>
              <StatusBadge status={d.status} />
            </div>
            {d.decision && <p className="mt-1 line-clamp-2 text-[12.5px] text-graphite">{d.decision}</p>}
            <p className="mt-1.5 text-[11.5px] text-pencil">
              Updated {timeAgo(d.updatedAt)}
              {d.linkedNodeIds.length > 0 && ` · ${d.linkedNodeIds.length} linked`}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-[12px] text-graphite">
        {label}
      </Label>
      {children(id)}
    </div>
  );
}

function DecisionEditor({
  decision,
  boardId,
  nodes,
  canEdit,
  selectedNodeId,
  onLocate,
  onBack,
}: {
  decision: DecisionSummary;
  boardId: string;
  nodes: AppNode[];
  canEdit: boolean;
  selectedNodeId: string | null;
  onLocate: (id: string) => void;
  onBack: () => void;
}) {
  const { update, remove } = useDecisionMutations(boardId);
  const [draft, setDraft] = useState({
    title: decision.title,
    question: decision.question,
    context: decision.context,
    alternatives: decision.alternatives.join("\n"),
    decision: decision.decision,
    reasoning: decision.reasoning,
  });

  const save = (input: UpdateDecisionInput) =>
    update.mutate(
      { id: decision.id, input },
      { onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save the decision.") },
    );

  const commitField = (key: keyof typeof draft) => {
    if (key === "alternatives") {
      const list = draft.alternatives.split("\n").map((s) => s.trim()).filter(Boolean);
      if (JSON.stringify(list) !== JSON.stringify(decision.alternatives)) save({ alternatives: list });
      return;
    }
    const value = draft[key].trim();
    if (key === "title" && !value) return;
    if (value !== decision[key]) save({ [key]: value });
  };

  const bind = (key: keyof typeof draft) => ({
    value: draft[key],
    readOnly: !canEdit,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft((d) => ({ ...d, [key]: e.target.value })),
    onBlur: () => commitField(key),
    className: "bg-surface text-[13px]",
  });

  const linked = decision.linkedNodeIds;
  const titleOf = (id: string) => {
    const n = nodes.find((x) => x.id === id);
    return n ? nodeTitle(n.type as NodeKind, n.data) : null;
  };

  return (
    <div className="flex h-full flex-col" data-testid="decision-editor">
      <header className="flex items-center gap-2 border-b border-rule px-2 py-2">
        <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="Back to decisions">
          <ArrowLeft />
        </Button>
        <h2 className="min-w-0 flex-1 truncate font-sans text-[13px] font-semibold text-ink">Decision record</h2>
        {canEdit && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Delete decision"
            className="text-graphite hover:text-destructive"
            onClick={() =>
              remove.mutate(decision.id, {
                onSuccess: onBack,
                onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't delete."),
              })
            }
          >
            <Trash2 />
          </Button>
        )}
      </header>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        <Field label="Title">
          {(id) => (
          <Input id={id} {...bind("title")} maxLength={140} />
          )}
        </Field>
        <Field label="Status">
          {(id) => (
          <Select value={decision.status} onValueChange={(v) => save({ status: v as DecisionStatus })} disabled={!canEdit}>
            <SelectTrigger id={id} className="h-8 w-full bg-surface text-[13px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DECISION_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          )}
        </Field>
        <Field label="Technical question">
          {(id) => (
          <AutoTextarea id={id} {...bind("question")} rows={2} placeholder="How should services exchange order events?" />
          )}
        </Field>
        <Field label="Context">
          {(id) => (
          <AutoTextarea id={id} {...bind("context")} rows={3} placeholder="Constraints, scale, team experience…" />
          )}
        </Field>
        <Field label="Alternatives (one per line)">
          {(id) => (
          <AutoTextarea id={id} {...bind("alternatives")} rows={3} placeholder={"Kafka\nRabbitMQ\nPostgres outbox"} />
          )}
        </Field>
        <Field label="Final decision">
          {(id) => (
          <AutoTextarea id={id} {...bind("decision")} rows={2} />
          )}
        </Field>
        <Field label="Reasoning">
          {(id) => (
          <AutoTextarea id={id} {...bind("reasoning")} rows={4} />
          )}
        </Field>

        <section className="space-y-2">
          <h3 className="font-sans text-[12px] font-medium text-graphite">Linked nodes</h3>
          {linked.length === 0 && <p className="text-[12.5px] text-pencil">Not linked to anything on the canvas.</p>}
          <ul className="flex flex-wrap gap-1.5">
            {linked.map((id) => {
              const t = titleOf(id);
              return (
                <li key={id} className="flex items-center rounded-[5px] border border-rule bg-surface text-[12px]">
                  <button
                    type="button"
                    disabled={!t}
                    onClick={() => onLocate(id)}
                    className="flex items-center gap-1 px-2 py-1 hover:text-ink disabled:text-pencil"
                  >
                    <Crosshair className="size-3" />
                    {t ?? "Deleted node"}
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      aria-label={`Unlink ${t ?? "node"}`}
                      onClick={() => save({ linkedNodeIds: linked.filter((x) => x !== id) })}
                      className="border-l border-rule px-1.5 py-1 text-pencil hover:text-ink"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {canEdit && selectedNodeId && !linked.includes(selectedNodeId) && titleOf(selectedNodeId) && (
            <Button variant="outline" size="sm" onClick={() => save({ linkedNodeIds: [...linked, selectedNodeId] })}>
              <Link2 />
              Link “{titleOf(selectedNodeId)}”
            </Button>
          )}
          {canEdit && !selectedNodeId && <p className="text-[11.5px] text-pencil">Select a node on the canvas to link it.</p>}
        </section>

        <section className="space-y-2 border-t border-rule pt-4">
          <h3 className="font-sans text-[12px] font-medium text-graphite">Contributors</h3>
          <div className="flex flex-wrap gap-2">
            {decision.contributors.map((c) => (
              <span key={c.id} className="flex items-center gap-1.5 text-[12.5px]">
                <UserAvatar user={c} size={20} />
                {c.name}
              </span>
            ))}
          </div>
          <p className="text-[11.5px] text-pencil">
            Recorded {formatDate(decision.createdAt)} by {decision.createdBy.name}
            {decision.decidedAt && ` · accepted ${formatDate(decision.decidedAt)}`}
          </p>
        </section>
      </div>
    </div>
  );
}
