"use client";

import { Check, Copy, Link2, Lock, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { resolveBoardRole, type BoardDetail, type BoardRole, type MemberSummary } from "@stackframe/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { UserAvatar } from "@/components/common";
import { BoardJoinLink } from "@/components/app/waiting-room";
import { useBoardPermissions, useSetBoardPermission, useShareBoard, useUpdateBoard } from "@/lib/queries";
import { cn } from "@/lib/utils";

const ROLE_LABEL: Record<BoardRole, string> = { EDITOR: "Can edit", VIEWER: "Can view" };

export function ShareDialog({
  open,
  onOpenChange,
  board,
  members,
  canManage,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  board: BoardDetail;
  members: MemberSummary[];
  canManage: boolean;
}) {
  const updateBoard = useUpdateBoard(board);
  const share = useShareBoard(board.id);
  const permissions = useBoardPermissions(board.id, open);
  const setPermission = useSetBoardPermission(board.id);
  const [copied, setCopied] = useState(false);

  const explicit = new Map((permissions.data ?? []).map((p) => [p.userId, p.role]));
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "That didn't work.");

  const copy = async () => {
    if (!board.shareUrl) return;
    await navigator.clipboard.writeText(board.shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg gap-0 p-0">
        <DialogHeader className="border-b border-rule px-5 py-4">
          <DialogTitle>Share “{board.name}”</DialogTitle>
          <DialogDescription>Control who in {board.workspace.name} can open this board, and whether anyone with a link can view it.</DialogDescription>
        </DialogHeader>

        <section className="space-y-2 border-b border-rule px-5 py-4">
          <h3 className="font-sans text-[12px] font-semibold text-graphite">Who can open it</h3>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Board visibility">
            {(
              [
                ["WORKSPACE", Users, "Everyone in the workspace", "Members get access by their workspace role."],
                ["PRIVATE", Lock, "Only invited people", "Workspace owners and admins can always open it."],
              ] as const
            ).map(([value, Icon, title, hint]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={board.visibility === value}
                disabled={!canManage || updateBoard.isPending}
                onClick={() => updateBoard.mutate({ visibility: value }, { onError: fail })}
                className={cn(
                  "rounded-[8px] border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed",
                  board.visibility === value ? "border-ink bg-marker-soft" : "border-rule hover:border-rule-strong",
                )}
              >
                <Icon className="mb-1.5 size-4" />
                <span className="block text-[13px] font-medium text-ink">{title}</span>
                <span className="block text-[11.5px] leading-snug text-graphite">{hint}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="max-h-64 space-y-1 overflow-y-auto border-b border-rule px-5 py-4">
          <h3 className="mb-2 font-sans text-[12px] font-semibold text-graphite">People</h3>
          {members.map((m) => {
            const effective = resolveBoardRole({
              workspaceRole: m.role,
              visibility: board.visibility,
              isCreator: m.userId === board.createdBy.id,
              explicitRole: explicit.get(m.userId) ?? null,
            });
            const fixed = m.role === "OWNER" || m.role === "ADMIN" || m.userId === board.createdBy.id;
            const current = explicit.get(m.userId) ?? "default";
            return (
              <div key={m.userId} className="flex items-center gap-2.5 py-1">
                <UserAvatar user={m.user} size={26} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-ink">{m.user.name}</p>
                  <p className="truncate text-[11.5px] text-graphite">
                    {m.userId === board.createdBy.id ? "Created this board" : `Workspace ${m.role.toLowerCase()}`}
                  </p>
                </div>
                {fixed || !canManage ? (
                  <span className="text-[12px] text-graphite">{effective ? ROLE_LABEL[effective] : "No access"}</span>
                ) : (
                  <Select
                    value={current}
                    onValueChange={(v) =>
                      setPermission.mutate({ userId: m.userId, role: v === "default" ? null : (v as BoardRole) }, { onError: fail })
                    }
                  >
                    <SelectTrigger size="sm" className="w-36 text-[12px]" aria-label={`Access for ${m.user.name}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="default">
                        {board.visibility === "PRIVATE" ? "No access" : `Default (${m.role === "EDITOR" ? "edit" : "view"})`}
                      </SelectItem>
                      <SelectItem value="EDITOR">Can edit</SelectItem>
                      <SelectItem value="VIEWER">Can view</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
            );
          })}
          <p className="pt-2 text-[11.5px] text-pencil">
            Need someone new?{" "}
            <Link href={`/app/${board.workspaceId}/members`} className="font-medium text-ink underline underline-offset-2">
              Invite them to the workspace
            </Link>
            .
          </p>
        </section>

        <BoardJoinLink workspaceId={board.workspaceId} boardId={board.id} />

        <section className="space-y-3 px-5 py-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="flex items-center gap-1.5 font-sans text-[13px] font-medium text-ink">
                <Link2 className="size-4" />
                Read-only link
              </h3>
              <p className="text-[12px] text-graphite">Anyone with the link can view the last saved version. They can&apos;t edit or comment.</p>
            </div>
            <Switch
              checked={board.shareEnabled}
              disabled={!canManage || share.isPending}
              onCheckedChange={(enabled) => share.mutate(enabled, { onError: fail })}
              aria-label="Read-only link"
            />
          </div>
          {board.shareEnabled && board.shareUrl && (
            <div className="flex gap-2">
              <Input readOnly value={board.shareUrl} aria-label="Share link" className="h-8 bg-paper font-mono text-[12px]" onFocus={(e) => e.target.select()} />
              <Button size="sm" variant="outline" className="h-8" onClick={() => void copy()}>
                {copied ? <Check /> : <Copy />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          )}
          {board.shareEnabled && !board.shareUrl && <p className="text-[12px] text-graphite">Link sharing is on. Ask an editor for the link.</p>}
          <p className="text-[11.5px] text-pencil">Turning the link off and on again creates a new link and disables the old one.</p>
        </section>
      </DialogContent>
    </Dialog>
  );
}
