"use client";

import { ArrowLeft, History, RotateCcw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { nodeTitle, type BoardDetail, type BoardDocument, type NodeKind, type SnapshotDetail } from "@stackframe/shared";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState, formatDate, timeAgo, UserAvatar } from "@/components/common";
import { useCreateSnapshot, useRestoreSnapshot, useSnapshot, useSnapshots } from "@/lib/queries";

export function HistoryPanel({
  boardId,
  canEdit,
  getDocument,
  onRestored,
}: {
  boardId: string;
  canEdit: boolean;
  getDocument: () => BoardDocument;
  onRestored: (detail: BoardDetail) => void;
}) {
  const snapshots = useSnapshots(boardId);
  const create = useCreateSnapshot(boardId);
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  if (selected) {
    return (
      <SnapshotView
        boardId={boardId}
        snapshotId={selected}
        canEdit={canEdit}
        current={getDocument()}
        onBack={() => setSelected(null)}
        onRestored={onRestored}
      />
    );
  }

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      await create.mutateAsync({ name: trimmed, document: getDocument() });
      setName("");
      toast.success(`Saved snapshot “${trimmed}”`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save the snapshot.");
    }
  };

  return (
    <div className="flex h-full flex-col" data-testid="history-panel">
      <header className="space-y-3 border-b border-rule px-4 py-3">
        <h2 className="font-sans text-[13px] font-semibold text-ink">Version history</h2>
        {canEdit && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name this version, e.g. Before sharding"
              aria-label="Snapshot name"
              maxLength={80}
              className="h-8 bg-surface text-[13px]"
            />
            <Button type="submit" size="sm" className="h-8" disabled={!name.trim() || create.isPending}>
              {create.isPending ? "Saving…" : "Save"}
            </Button>
          </form>
        )}
      </header>
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {snapshots.isLoading && (
          <div className="space-y-2 p-2">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        )}
        {snapshots.error && <ErrorState error={snapshots.error} onRetry={() => snapshots.refetch()} />}
        {snapshots.data?.length === 0 && (
          <EmptyState title="No snapshots yet" className="m-2">
            Save a named snapshot before a big change. You can compare any snapshot with the board and restore it later.
          </EmptyState>
        )}
        <ol className="relative">
          {snapshots.data?.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => setSelected(s.id)}
                className="group flex w-full items-start gap-3 rounded-[6px] px-2 py-2.5 text-left hover:bg-paper"
                data-testid="snapshot-item"
              >
                <History className="mt-0.5 size-4 shrink-0 text-pencil group-hover:text-ink" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink">{s.name}</span>
                  <span className="block text-[11.5px] text-graphite">
                    {s.createdBy.name} · <time dateTime={s.createdAt}>{timeAgo(s.createdAt)}</time> · {s.nodeCount} nodes
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function DiffList({ label, ids, doc, tone }: { label: string; ids: string[]; doc: BoardDocument; tone: string }) {
  if (!ids.length) return null;
  const titleOf = (id: string) => {
    const n = doc.nodes.find((x) => x.id === id);
    return n ? nodeTitle(n.type as NodeKind, n.data) : id;
  };
  return (
    <div>
      <p className="mb-1 text-[12px] font-medium text-graphite">{label}</p>
      <ul className="space-y-0.5 text-[13px]">
        {ids.map((id) => (
          <li key={id} className="flex items-center gap-2">
            <span className="size-1.5 shrink-0 rounded-full" style={{ background: tone }} aria-hidden />
            <span className="truncate">{titleOf(id)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SnapshotView({
  boardId,
  snapshotId,
  canEdit,
  current,
  onBack,
  onRestored,
}: {
  boardId: string;
  snapshotId: string;
  canEdit: boolean;
  current: BoardDocument;
  onBack: () => void;
  onRestored: (detail: BoardDetail) => void;
}) {
  const snapshot = useSnapshot(boardId, snapshotId);
  const restore = useRestoreSnapshot(boardId);
  const s: SnapshotDetail | undefined = snapshot.data;
  const diff = s?.diffFromCurrent;
  const unchanged = diff && !diff.addedNodes.length && !diff.removedNodes.length && !diff.changedNodes.length && !diff.addedEdges && !diff.removedEdges;

  return (
    <div className="flex h-full flex-col" data-testid="snapshot-view">
      <header className="flex items-center gap-2 border-b border-rule px-2 py-2">
        <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="Back to history">
          <ArrowLeft />
        </Button>
        <h2 className="min-w-0 flex-1 truncate font-sans text-[13px] font-semibold text-ink">{s?.name ?? "Snapshot"}</h2>
      </header>
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {snapshot.isLoading && <Skeleton className="h-32" />}
        {snapshot.error && <ErrorState error={snapshot.error} onRetry={() => snapshot.refetch()} />}
        {s && diff && (
          <>
            <div className="flex items-center gap-2.5">
              <UserAvatar user={s.createdBy} size={26} />
              <p className="text-[12.5px] text-graphite">
                Saved by <span className="font-medium text-ink">{s.createdBy.name}</span>
                <br />
                <time dateTime={s.createdAt}>{formatDate(s.createdAt)}</time>
              </p>
            </div>
            {s.description && <p className="text-[13px] text-graphite">{s.description}</p>}
            <section className="space-y-3 rounded-[8px] border border-rule bg-surface p-3">
              <h3 className="font-sans text-[12px] font-semibold text-ink">Restoring this version would</h3>
              {unchanged ? (
                <p className="text-[13px] text-graphite">Change nothing. The board matches this snapshot.</p>
              ) : (
                <>
                  <DiffList label="Bring back" ids={diff.addedNodes} doc={s.document} tone="var(--rel-writes)" />
                  <DiffList label="Remove" ids={diff.removedNodes} doc={current} tone="var(--destructive)" />
                  <DiffList label="Revert edits to" ids={diff.changedNodes} doc={current} tone="var(--marker-deep)" />
                  {(diff.addedEdges > 0 || diff.removedEdges > 0) && (
                    <p className="text-[12.5px] text-graphite">
                      Connections: {diff.addedEdges} restored, {diff.removedEdges} removed
                    </p>
                  )}
                </>
              )}
              <p className="border-t border-rule pt-2 text-[11.5px] text-pencil">
                Snapshot has {s.nodeCount} nodes and {s.edgeCount} connections. Positions aren&apos;t compared.
              </p>
            </section>
            {canEdit && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button className="w-full" disabled={restore.isPending} data-testid="restore-snapshot">
                    <RotateCcw />
                    Restore this version
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Restore “{s.name}”?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Everyone on the board will see it change. The current state is saved to history first, so you can
                      switch back.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={async () => {
                        try {
                          const detail = await restore.mutateAsync(s.id);
                          onRestored(detail);
                          toast.success(`Restored “${s.name}”`);
                          onBack();
                        } catch (error) {
                          toast.error(error instanceof Error ? error.message : "Couldn't restore the snapshot.");
                        }
                      }}
                    >
                      Restore
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </>
        )}
      </div>
    </div>
  );
}
