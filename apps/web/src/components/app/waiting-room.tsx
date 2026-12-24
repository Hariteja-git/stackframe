"use client";

import { Check, Copy, DoorOpen, Link2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { canAssignRole, canWorkspace, type PendingJoinRequest, type WorkspaceRole, type WorkspaceSummary } from "@stackframe/shared";
import { formatDate, UserAvatar } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ApiRequestError } from "@/lib/api";
import { useAnswerJoinRequest, useJoinLink, useJoinRequests, useSetJoinLink, useWorkspace } from "@/lib/queries";

type AdmitRole = Exclude<WorkspaceRole, "OWNER">;
const ADMIT_ROLES: { role: AdmitRole; label: string }[] = [
  { role: "EDITOR", label: "Editor" },
  { role: "VIEWER", label: "Viewer" },
  { role: "ADMIN", label: "Admin" },
];

export function CopyField({ value, label, buttonLabel = "Copy link" }: { value: string; label: string; buttonLabel?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-2">
      <Input readOnly value={value} aria-label={label} className="h-8 bg-paper font-mono text-[12px]" onFocus={(e) => e.target.select()} />
      <Button
        size="sm"
        variant="outline"
        className="h-8 shrink-0"
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        }}
      >
        {copied ? <Check /> : <Copy />}
        {copied ? "Copied" : buttonLabel}
      </Button>
    </div>
  );
}

/** The workspace's join link: on/off and copy. Shown to owners and admins. */
export function JoinLinkCard({ workspace }: { workspace: WorkspaceSummary }) {
  const link = useJoinLink(workspace.id, true);
  const setLink = useSetJoinLink(workspace.id);
  const on = Boolean(link.data?.url);

  return (
    <section className="rounded-[10px] border border-rule bg-surface p-4" aria-labelledby="join-link-heading" data-testid="join-link-card">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="join-link-heading" className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            <Link2 className="size-4 text-graphite" aria-hidden />
            Join link
          </h2>
          <p className="mt-0.5 max-w-prose text-[13px] text-graphite">
            Works like a meeting link. Anyone who opens it can ask to join, and they wait until an owner or admin lets them in. The link
            alone never gives access.
          </p>
        </div>
        <Switch
          aria-label="Join link"
          checked={on}
          disabled={link.isLoading || setLink.isPending}
          onCheckedChange={(enabled) =>
            setLink.mutate(enabled, {
              onSuccess: () => toast.success(enabled ? "Join link is on" : "Join link is off. The old link no longer works."),
              onError: (err) => toast.error(err instanceof ApiRequestError ? err.message : "Couldn't change the join link."),
            })
          }
        />
      </div>
      {link.isLoading && <Skeleton className="mt-3 h-8" />}
      {link.data?.url && (
        <div className="mt-3 space-y-1.5">
          <CopyField value={link.data.url} label="Join link address" />
          <p className="text-[12px] text-pencil">Turning the link off and on again creates a new one and disables this one.</p>
        </div>
      )}
    </section>
  );
}

function WaitingRow({ request, workspace, compact }: { request: PendingJoinRequest; workspace: WorkspaceSummary; compact?: boolean }) {
  const roles = ADMIT_ROLES.filter((r) => canAssignRole(workspace.role, "VIEWER", r.role));
  const [role, setRole] = useState<AdmitRole>("EDITOR");
  const answer = useAnswerJoinRequest(workspace.id);
  const respond = (admit: boolean) =>
    answer.mutate(admit ? { id: request.id, admit: true, role } : { id: request.id, admit: false }, {
      onSuccess: () => toast.success(admit ? `${request.user.name} is in` : `Denied ${request.user.name}`),
      onError: (err) => toast.error(err instanceof ApiRequestError ? err.message : "Couldn't answer the request."),
    });

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5" data-testid="join-request">
      <UserAvatar user={request.user} size={compact ? 28 : 32} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-medium text-ink">{request.user.name}</p>
        <p className="truncate text-[12.5px] text-graphite">
          {request.user.email}
          {request.boardName ? ` · for ${request.boardName}` : ""}
          {compact ? "" : ` · waiting since ${formatDate(request.createdAt)}`}
        </p>
      </div>
      <div className="flex items-center gap-1.5">
        <Select value={role} onValueChange={(v) => setRole(v as AdmitRole)}>
          <SelectTrigger size="sm" className="w-[6.5rem]" aria-label={`Role for ${request.user.name}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {roles.map((r) => (
              <SelectItem key={r.role} value={r.role}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" className="h-7" disabled={answer.isPending} onClick={() => respond(true)}>
          Admit
        </Button>
        <Button size="sm" variant="ghost" className="h-7 text-graphite" disabled={answer.isPending} onClick={() => respond(false)}>
          Deny
        </Button>
      </div>
    </li>
  );
}

/** Everyone currently waiting, with Admit and Deny. */
export function WaitingList({ workspace, compact }: { workspace: WorkspaceSummary; compact?: boolean }) {
  const requests = useJoinRequests(workspace.id, true);
  if (requests.isLoading) return <Skeleton className="h-12" />;
  if (!requests.data?.length) {
    return <p className="text-[13px] text-graphite">Nobody is waiting. People who open the join link show up here.</p>;
  }
  return (
    <ul className="divide-y divide-rule" data-testid="waiting-list">
      {requests.data.map((r) => (
        <WaitingRow key={r.id} request={r} workspace={workspace} compact={compact} />
      ))}
    </ul>
  );
}

/**
 * Board top bar: appears for owners and admins when someone is waiting, the
 * way a meeting host sees who's in the waiting room.
 */
export function WaitingRoomButton({ workspace }: { workspace: WorkspaceSummary }) {
  const requests = useJoinRequests(workspace.id, true);
  const count = requests.data?.length ?? 0;
  if (count === 0) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" className="mr-1 h-8 border-marker-deep/60 bg-marker-soft text-ink" data-testid="waiting-room-button">
          <DoorOpen />
          {count} waiting
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(26rem,calc(100vw-2rem))] p-3">
        <p className="mb-1 text-[13px] font-semibold text-ink">Waiting to join {workspace.name}</p>
        <WaitingList workspace={workspace} compact />
      </PopoverContent>
    </Popover>
  );
}

/** Shows the waiting-room button on a board, but only to the workspace's owners and admins. */
export function BoardWaitingRoom({ workspaceId }: { workspaceId: string }) {
  const workspace = useWorkspace(workspaceId);
  if (!workspace.data || !canWorkspace(workspace.data.role, "members.invite")) return null;
  return <WaitingRoomButton workspace={workspace.data} />;
}

/** Share dialog section: the workspace join link, pointed at this board. */
export function BoardJoinLink({ workspaceId, boardId }: { workspaceId: string; boardId: string }) {
  const workspace = useWorkspace(workspaceId);
  const canInvite = Boolean(workspace.data && canWorkspace(workspace.data.role, "members.invite"));
  const link = useJoinLink(workspaceId, canInvite);
  const setLink = useSetJoinLink(workspaceId);
  if (!canInvite) return null;

  return (
    <section className="space-y-2.5 border-b border-rule px-5 py-4" data-testid="board-join-link">
      <h3 className="flex items-center gap-1.5 font-sans text-[13px] font-medium text-ink">
        <DoorOpen className="size-4" />
        Invite with a link
      </h3>
      <p className="text-[12px] text-graphite">
        Like a meeting link. People who open it ask to join and wait until you let them in, then land on this board.
      </p>
      {link.isLoading ? (
        <Skeleton className="h-8" />
      ) : link.data?.url ? (
        <CopyField value={`${link.data.url}?board=${boardId}`} label="Join link to this board" />
      ) : (
        <Button
          size="sm"
          variant="outline"
          className="h-8"
          disabled={setLink.isPending}
          onClick={() =>
            setLink.mutate(true, { onError: (err) => toast.error(err instanceof ApiRequestError ? err.message : "Couldn't turn on the join link.") })
          }
        >
          <Link2 />
          Turn on the join link
        </Button>
      )}
    </section>
  );
}
