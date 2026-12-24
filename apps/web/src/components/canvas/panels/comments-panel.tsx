"use client";

import { Check, Crosshair, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { nodeTitle, type CommentSummary, type MemberSummary, type NodeKind } from "@stackframe/shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState, MentionText, timeAgo, UserAvatar } from "@/components/common";
import { useCommentMutations, useComments } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { AppNode } from "../types";
import { CommentComposer } from "./comment-composer";

type Filter = "open" | "resolved";

export function CommentsPanel({
  boardId,
  nodes,
  members,
  focusNodeId,
  onClearFocus,
  onLocate,
  canModerate,
  currentUserId,
}: {
  boardId: string;
  nodes: AppNode[];
  members: MemberSummary[];
  /** When set, the composer attaches new threads to this node and the list shows its threads first. */
  focusNodeId: string | null;
  onClearFocus: () => void;
  onLocate: (nodeId: string) => void;
  canModerate: boolean;
  currentUserId: string | null;
}) {
  const [filter, setFilter] = useState<Filter>("open");
  const comments = useComments(boardId);
  const { create, reply, resolve, remove } = useCommentMutations(boardId);
  const focusNode = focusNodeId ? nodes.find((n) => n.id === focusNodeId) : undefined;
  const titleOf = (id: string) => {
    const n = nodes.find((x) => x.id === id);
    return n ? nodeTitle(n.type as NodeKind, n.data) : "Deleted node";
  };

  const threads = (comments.data ?? [])
    .filter((c) => (filter === "open" ? !c.resolved : c.resolved))
    .filter((c) => !focusNodeId || c.nodeId === focusNodeId);

  const fail = (error: unknown) => toast.error(error instanceof Error ? error.message : "That didn't work.");
  /** Shows the error and rethrows so the composer keeps the draft. */
  const failAndKeep = (error: unknown): never => {
    fail(error);
    throw error;
  };

  return (
    <div className="flex h-full flex-col" data-testid="comments-panel">
      <header className="space-y-3 border-b border-rule px-4 py-3">
        <div className="flex items-center justify-between">
          <h2 className="font-sans text-[13px] font-semibold text-ink">Comments</h2>
          <div className="flex rounded-[6px] border border-rule p-0.5 text-[12px]" role="tablist" aria-label="Comment filter">
            {(["open", "resolved"] as const).map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={cn("rounded-[4px] px-2 py-0.5 capitalize", filter === f ? "bg-ink text-white" : "text-graphite hover:text-ink")}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        {focusNode ? (
          <div className="flex items-center justify-between gap-2 rounded-[6px] bg-marker-soft px-2.5 py-1.5 text-[12px]">
            <span className="truncate">
              On <span className="font-semibold">{nodeTitle(focusNode.type as NodeKind, focusNode.data)}</span>
            </span>
            <button onClick={onClearFocus} className="shrink-0 font-medium text-graphite underline underline-offset-2 hover:text-ink">
              Show all
            </button>
          </div>
        ) : null}
        <CommentComposer
          members={members}
          placeholder={focusNode ? "Comment on this node…" : "Comment on the board…"}
          submitLabel="Comment"
          pending={create.isPending}
          onSubmit={(body) => create.mutateAsync({ body, nodeId: focusNodeId }).catch(failAndKeep)}
        />
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {comments.isLoading && (
          <div className="space-y-3">
            <Skeleton className="h-20" />
            <Skeleton className="h-16" />
          </div>
        )}
        {comments.error && <ErrorState error={comments.error} onRetry={() => comments.refetch()} />}
        {comments.data && threads.length === 0 && (
          <EmptyState title={filter === "open" ? "No open threads" : "Nothing resolved yet"}>
            {filter === "open"
              ? "Start a discussion above, or select a node and press the comment button to attach one to it."
              : "Resolved threads land here so the canvas stays readable."}
          </EmptyState>
        )}
        {threads.map((thread) => (
          <Thread
            key={thread.id}
            thread={thread}
            members={members}
            nodeLabel={thread.nodeId ? titleOf(thread.nodeId) : null}
            onLocate={thread.nodeId && nodes.some((n) => n.id === thread.nodeId) ? () => onLocate(thread.nodeId!) : undefined}
            canModerate={canModerate || thread.author.id === currentUserId}
            replying={reply.isPending}
            onReply={(body) => reply.mutateAsync({ commentId: thread.id, body }).catch(failAndKeep)}
            onResolve={(resolved) => resolve.mutate({ commentId: thread.id, resolved }, { onError: fail })}
            onDelete={() => remove.mutate(thread.id, { onError: fail })}
          />
        ))}
      </div>
    </div>
  );
}

function Thread({
  thread,
  members,
  nodeLabel,
  onLocate,
  canModerate,
  replying,
  onReply,
  onResolve,
  onDelete,
}: {
  thread: CommentSummary;
  members: MemberSummary[];
  nodeLabel: string | null;
  onLocate?: () => void;
  canModerate: boolean;
  replying: boolean;
  onReply: (body: string) => Promise<unknown>;
  onResolve: (resolved: boolean) => void;
  onDelete: () => void;
}) {
  const [showReply, setShowReply] = useState(false);
  return (
    <article className={cn("rounded-[8px] border border-rule bg-surface", thread.resolved && "opacity-75")} data-testid="comment-thread">
      {nodeLabel && (
        <button
          type="button"
          onClick={onLocate}
          disabled={!onLocate}
          className="flex w-full items-center gap-1.5 border-b border-rule px-3 py-1.5 text-left text-[11.5px] text-graphite hover:text-ink disabled:cursor-default"
        >
          <Crosshair className="size-3" />
          <span className="truncate">{nodeLabel}</span>
        </button>
      )}
      <div className="space-y-3 px-3 py-2.5">
        {[{ id: thread.id, author: thread.author, body: thread.body, createdAt: thread.createdAt }, ...thread.replies].map((c, i) => (
          <div key={c.id} className={cn("flex gap-2.5", i > 0 && "pl-2")}>
            <UserAvatar user={c.author} size={22} />
            <div className="min-w-0 flex-1">
              <p className="text-[12px]">
                <span className="font-semibold text-ink">{c.author.name}</span>{" "}
                <time dateTime={c.createdAt} className="text-pencil">
                  {timeAgo(c.createdAt)}
                </time>
              </p>
              <p className="mt-0.5 text-[13px] leading-relaxed break-words whitespace-pre-wrap text-ink">
                <MentionText body={c.body} />
              </p>
            </div>
          </div>
        ))}
      </div>
      <footer className="border-t border-rule px-3 py-2">
        {showReply ? (
          <CommentComposer
            members={members}
            placeholder="Reply…"
            submitLabel="Reply"
            pending={replying}
            autoFocus
            compact
            onSubmit={async (body) => {
              await onReply(body);
              setShowReply(false);
            }}
          />
        ) : (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => setShowReply(true)}>
              Reply
            </Button>
            {canModerate && (
              <>
                <Button variant="ghost" size="sm" onClick={() => onResolve(!thread.resolved)}>
                  {thread.resolved ? <RotateCcw /> : <Check />}
                  {thread.resolved ? "Reopen" : "Resolve"}
                </Button>
                <Button variant="ghost" size="icon-sm" className="ml-auto text-graphite hover:text-destructive" onClick={onDelete} aria-label="Delete thread">
                  <Trash2 />
                </Button>
              </>
            )}
          </div>
        )}
      </footer>
    </article>
  );
}
