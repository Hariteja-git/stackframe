"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { canWorkspace } from "@stackframe/shared";
import { PageHeader } from "@/components/app/workspace-shell";
import { formatDate } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDeleteWorkspace, useRenameWorkspace } from "@/lib/queries";
import { useCurrentWorkspace } from "@/lib/use-current-workspace";

const TYPE_LABEL = { PERSONAL: "Personal", TEAM: "Product team", AGENCY: "Client work", EDUCATION: "Education" } as const;

export default function SettingsPage() {
  const workspace = useCurrentWorkspace();
  const rename = useRenameWorkspace(workspace.id);
  const [name, setName] = useState(workspace.name);
  const canRename = canWorkspace(workspace.role, "workspace.rename");
  const canDelete = canWorkspace(workspace.role, "workspace.delete");

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-5 py-8 sm:px-8 lg:py-10">
      <PageHeader title="Settings" description={`${TYPE_LABEL[workspace.type]} workspace, created ${formatDate(workspace.createdAt)}.`} />
      <section className="rounded-[10px] border border-rule bg-surface p-5" aria-labelledby="name-heading">
        <h2 id="name-heading" className="text-[15px] font-semibold text-ink">
          Workspace name
        </h2>
        <form
          className="mt-3 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const next = name.trim();
            if (!next || next === workspace.name) return;
            rename.mutate(next, { onSuccess: () => toast.success("Workspace renamed"), onError: (err) => toast.error(err.message) });
          }}
        >
          <Input
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            disabled={!canRename}
            aria-label="Workspace name"
            className="max-w-sm"
          />
          {canRename && (
            <Button type="submit" disabled={rename.isPending || !name.trim() || name.trim() === workspace.name}>
              {rename.isPending ? "Saving…" : "Save name"}
            </Button>
          )}
        </form>
        {!canRename && <p className="mt-2 text-[12.5px] text-graphite">Only owners and admins can rename the workspace.</p>}
      </section>
      {canDelete && <DangerZone />}
    </div>
  );
}

function DangerZone() {
  const workspace = useCurrentWorkspace();
  const remove = useDeleteWorkspace(workspace.id);
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const matches = confirm.trim() === workspace.name;

  return (
    <section className="rounded-[10px] border border-destructive/30 bg-surface p-5" aria-labelledby="danger-heading">
      <h2 id="danger-heading" className="text-[15px] font-semibold text-ink">
        Delete workspace
      </h2>
      <p className="mt-1 text-[13.5px] text-graphite">
        Deletes every board, comment, decision record and snapshot in {workspace.name}, and removes all members. This can&apos;t be undone.
      </p>
      <Dialog onOpenChange={(o) => o && setConfirm("")}>
        <DialogTrigger asChild>
          <Button variant="outline" className="mt-4 border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive">
            Delete workspace
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-md">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!matches) return;
              remove.mutate(confirm.trim(), {
                onSuccess: () => {
                  toast.success(`Deleted ${workspace.name}`);
                  router.replace("/app");
                },
                onError: (err) => toast.error(err.message),
              });
            }}
          >
            <DialogHeader>
              <DialogTitle>Delete {workspace.name}?</DialogTitle>
              <DialogDescription>
                {workspace.boardCount} board{workspace.boardCount === 1 ? "" : "s"} and {workspace.memberCount} membership
                {workspace.memberCount === 1 ? "" : "s"} will be deleted.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-name">
                Type <span className="font-semibold">{workspace.name}</span> to confirm
              </Label>
              <Input id="confirm-name" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="submit" variant="destructive" disabled={!matches || remove.isPending} data-testid="confirm-delete-workspace">
                {remove.isPending ? "Deleting…" : "Delete forever"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
