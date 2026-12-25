"use client";

import Link from "next/link";
import { ActivityFeed } from "@/components/app/activity-feed";
import { BoardCard, NewBoardButton } from "@/components/app/boards";
import { PageHeader } from "@/components/app/workspace-shell";
import { EmptyState, ErrorState } from "@/components/common";
import { Skeleton } from "@/components/ui/skeleton";
import { useBoards, useMe } from "@/lib/queries";
import { useCurrentWorkspace } from "@/lib/use-current-workspace";

export default function WorkspaceOverview() {
  const workspace = useCurrentWorkspace();
  const me = useMe();
  const boards = useBoards(workspace.id);
  const recent = [...(boards.data ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6);
  const firstName = me.data?.user.name.split(" ")[0];

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 lg:py-10">
      <PageHeader
        title={firstName ? `Hello, ${firstName}` : workspace.name}
        description={`${workspace.name} · ${workspace.memberCount} member${workspace.memberCount === 1 ? "" : "s"} · ${workspace.onlineCount} online`}
        actions={<NewBoardButton workspace={workspace} />}
      />
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_320px]">
        <section aria-labelledby="recent-heading">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 id="recent-heading" className="text-[15px] font-semibold text-ink">
              Recently edited
            </h2>
            {(boards.data?.length ?? 0) > 6 && (
              <Link href={`/app/${workspace.id}/boards`} className="text-[13px] text-graphite hover:text-ink">
                All {boards.data!.length} boards
              </Link>
            )}
          </div>
          {boards.isLoading && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Skeleton className="h-44" />
              <Skeleton className="h-44" />
            </div>
          )}
          {boards.error && <ErrorState error={boards.error} onRetry={() => boards.refetch()} />}
          {boards.data?.length === 0 && (
            <EmptyState title="No boards yet" action={<NewBoardButton workspace={workspace} variant="outline" />}>
              {workspace.role === "VIEWER"
                ? "When editors create boards, you'll find them here."
                : "Create a board for the first system you want to map out."}
            </EmptyState>
          )}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {recent.map((b) => (
              <BoardCard key={b.id} board={b} workspace={workspace} />
            ))}
          </div>
        </section>
        <section aria-labelledby="activity-heading">
          <h2 id="activity-heading" className="mb-3 text-[15px] font-semibold text-ink">
            Activity
          </h2>
          <ActivityFeed workspaceId={workspace.id} />
        </section>
      </div>
    </div>
  );
}
