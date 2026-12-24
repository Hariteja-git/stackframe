"use client";

import { Lock, MoreHorizontal, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { canWorkspace, createBoardSchema, type BoardSummary, type WorkspaceSummary } from "@stackframe/shared";
import { timeAgo, UserAvatar } from "@/components/common";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { ApiRequestError } from "@/lib/api";
import { useCreateBoard, useDeleteBoard, useUpdateBoard } from "@/lib/queries";

export function NewBoardButton({ workspace, variant = "default" }: { workspace: WorkspaceSummary; variant?: "default" | "outline" }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPrivate, setPrivate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const create = useCreateBoard(workspace.id);
  const router = useRouter();

  if (!canWorkspace(workspace.role, "boards.create")) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createBoardSchema.safeParse({ name, description, visibility: isPrivate ? "PRIVATE" : "WORKSPACE" });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form");
      return;
    }
    try {
      const board = await create.mutateAsync(parsed.data);
      setOpen(false);
      router.push(`/app/${workspace.id}/boards/${board.id}`);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Couldn't create the board.");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setName("");
          setDescription("");
          setPrivate(false);
          setError(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant={variant} data-testid="new-board">
          <Plus />
          New board
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>New board</DialogTitle>
            <DialogDescription>One board per system, flow or part of the architecture works best.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="nb-name">Name</Label>
            <Input id="nb-name" autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Payments platform" aria-invalid={Boolean(error)} />
            {error && <p className="text-[13px] text-destructive">{error}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nb-desc">Description (optional)</Label>
            <AutoTextarea id="nb-desc" value={description} maxLength={500} rows={2} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <label className="flex items-start justify-between gap-4 rounded-[8px] border border-rule px-3 py-2.5">
            <span>
              <span className="flex items-center gap-1.5 text-[13.5px] font-medium text-ink">
                <Lock className="size-3.5" />
                Private board
              </span>
              <span className="block text-[12.5px] text-graphite">Only you, people you add, and workspace admins can open it.</span>
            </span>
            <Switch checked={isPrivate} onCheckedChange={setPrivate} aria-label="Private board" />
          </label>
          <DialogFooter>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? "Creating…" : "Create board"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A tiny abstract thumbnail: one block per node, sized by count. Real counts, no fake preview. */
function BoardGlyph({ count }: { count: number }) {
  const blocks = Math.min(count, 9);
  return (
    <div className="graph-paper relative h-24 overflow-hidden rounded-t-[10px] border-b border-rule" aria-hidden>
      <div className="absolute inset-0 flex flex-wrap content-center items-center justify-center gap-2 p-4">
        {Array.from({ length: blocks }, (_, i) => (
          <span
            key={i}
            className="h-4 rounded-[3px] border border-ink/70 bg-surface"
            style={{ width: 18 + ((i * 37) % 4) * 8 }}
          />
        ))}
        {count === 0 && <span className="text-[12px] text-pencil">Empty board</span>}
      </div>
    </div>
  );
}

export function BoardCard({ board, workspace }: { board: BoardSummary; workspace: WorkspaceSummary }) {
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const canManage = board.role === "EDITOR" && workspace.role !== "VIEWER";
  return (
    <article className="group relative rounded-[10px] border border-rule bg-surface transition-[border-color,box-shadow] hover:border-rule-strong hover:shadow-[var(--shadow-lift)]" data-testid="board-card">
      <Link href={`/app/${workspace.id}/boards/${board.id}`} className="block rounded-[10px] focus-visible:outline-none" aria-label={`Open ${board.name}`}>
        <BoardGlyph count={board.nodeCount} />
        <div className="px-3.5 pt-3 pb-3.5">
          <h3 className="flex items-center gap-1.5 pr-7 text-[14px] font-semibold text-ink">
            {board.visibility === "PRIVATE" && <Lock className="size-3.5 shrink-0 text-graphite" aria-label="Private" />}
            <span className="truncate">{board.name}</span>
          </h3>
          <p className="mt-1 flex items-center gap-1.5 text-[12px] text-graphite">
            <UserAvatar user={board.createdBy} size={16} />
            <span className="truncate">
              {board.nodeCount} node{board.nodeCount === 1 ? "" : "s"} · edited {timeAgo(board.updatedAt)}
            </span>
          </p>
        </div>
      </Link>
      {canManage && (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="absolute right-2 bottom-[18px] text-graphite" aria-label={`Actions for ${board.name}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setRenaming(true)}>Rename</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <RenameBoardDialog board={board} open={renaming} onOpenChange={setRenaming} />
          <DeleteBoardDialog board={board} open={deleting} onOpenChange={setDeleting} />
        </>
      )}
    </article>
  );
}

function RenameBoardDialog({ board, open, onOpenChange }: { board: BoardSummary; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [name, setName] = useState(board.name);
  const update = useUpdateBoard(board);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (o) setName(board.name);
      }}
    >
      <DialogContent className="max-w-sm">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const next = name.trim();
            if (!next) return;
            update.mutate(
              { name: next },
              { onSuccess: () => onOpenChange(false), onError: (err) => toast.error(err.message) },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>Rename board</DialogTitle>
          </DialogHeader>
          <Input autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} aria-label="Board name" />
          <DialogFooter>
            <Button type="submit" disabled={!name.trim() || update.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteBoardDialog({ board, open, onOpenChange }: { board: BoardSummary; open: boolean; onOpenChange: (o: boolean) => void }) {
  const remove = useDeleteBoard(board.workspaceId);
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete “{board.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes the board with its comments, decision records and version history. It can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-white hover:bg-destructive/90"
            onClick={() =>
              remove.mutate(board.id, {
                onSuccess: () => toast.success(`Deleted “${board.name}”`),
                onError: (err) => toast.error(err.message),
              })
            }
          >
            Delete board
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

