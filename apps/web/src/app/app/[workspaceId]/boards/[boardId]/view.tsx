"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { BoardLoading, BoardRoom } from "@/components/canvas/board-room";
import { ErrorState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { ApiRequestError } from "@/lib/api";
import { useBoard } from "@/lib/queries";

export default function BoardPage() {
  const { workspaceId, boardId } = useParams<{ workspaceId: string; boardId: string }>();
  const board = useBoard(boardId);
  const router = useRouter();

  // Keep the URL honest if a board is opened under the wrong workspace path.
  const actualWorkspace = board.data?.workspaceId;
  useEffect(() => {
    if (actualWorkspace && actualWorkspace !== workspaceId) router.replace(`/app/${actualWorkspace}/boards/${boardId}`);
  }, [actualWorkspace, workspaceId, boardId, router]);

  if (board.isLoading) return <BoardLoading />;
  if (board.error) {
    const notFound = board.error instanceof ApiRequestError && board.error.status === 404;
    return (
      <div className="graph-paper flex min-h-dvh items-center justify-center p-6">
        <div className="max-w-sm rounded-[12px] border border-rule bg-surface p-6" data-testid="board-unavailable">
          {notFound ? (
            <>
              <h1 className="text-[22px] font-semibold text-ink">This board isn&apos;t available</h1>
              <p className="mt-2 text-[14px] leading-relaxed text-graphite">
                It may have been deleted or made private, or the link is wrong. Ask the person who shared it to check your access.
              </p>
            </>
          ) : (
            <ErrorState error={board.error} onRetry={() => board.refetch()} />
          )}
          <Button asChild variant="outline" className="mt-4">
            <Link href={`/app/${workspaceId}`}>Back to workspace</Link>
          </Button>
        </div>
      </div>
    );
  }
  if (!board.data || board.data.workspaceId !== workspaceId) return <BoardLoading />;
  return <BoardRoom key={board.data.id} board={board.data} />;
}
