"use client";

import Link from "next/link";
import type { ActivitySummary } from "@stackframe/shared";
import { EmptyState, ErrorState, timeAgo, UserAvatar } from "@/components/common";
import { Skeleton } from "@/components/ui/skeleton";
import { useActivity } from "@/lib/queries";

const str = (v: unknown) => (typeof v === "string" ? v : "");
const role = (v: unknown) => str(v).toLowerCase();

function describe(a: ActivitySummary): string {
  const m = a.meta;
  switch (a.type) {
    case "workspace.created":
      return "created the workspace";
    case "member.joined":
      return `joined as ${role(m.role) || "a member"}`;
    case "member.removed":
      return m.left ? "left the workspace" : `removed ${str(m.member)}`;
    case "member.role_changed":
      return `changed ${str(m.member)} from ${role(m.from)} to ${role(m.to)}`;
    case "board.created":
      return "created board";
    case "board.renamed":
      return `renamed “${str(m.from)}” to`;
    case "board.deleted":
      return `deleted board “${str(m.boardName)}”`;
    case "snapshot.created":
      return `saved snapshot “${str(m.snapshot)}” of`;
    case "snapshot.restored":
      return `restored “${str(m.snapshot)}” on`;
    case "comment.created":
      return "commented on";
    case "decision.created":
      return `recorded decision “${str(m.title)}” on`;
    case "decision.updated":
      return `updated decision “${str(m.title)}” on`;
  }
}

export function ActivityFeed({ workspaceId }: { workspaceId: string }) {
  const activity = useActivity(workspaceId);
  if (activity.isLoading) return <Skeleton className="h-48" />;
  if (activity.error) return <ErrorState error={activity.error} onRetry={() => activity.refetch()} />;
  const items = activity.data ?? [];
  if (!items.length) return <EmptyState title="No activity yet">Board changes, snapshots, decisions and new members will be listed here.</EmptyState>;
  return (
    <ol className="space-y-0" data-testid="activity-feed">
      {items.map((a) => (
        <li key={a.id} className="flex gap-3 border-b border-rule py-2.5 last:border-0">
          <UserAvatar user={a.actor} size={24} />
          <p className="min-w-0 flex-1 text-[13px] leading-snug text-graphite">
            <span className="font-medium text-ink">{a.actor.name}</span> {describe(a)}{" "}
            {a.boardId && a.boardName && a.type !== "board.deleted" && (
              <Link href={`/app/${workspaceId}/boards/${a.boardId}`} className="font-medium text-ink underline decoration-rule-strong underline-offset-2 hover:decoration-ink">
                {a.boardName}
              </Link>
            )}
            <span className="block text-[11.5px] text-pencil">{timeAgo(a.createdAt)}</span>
          </p>
        </li>
      ))}
    </ol>
  );
}
