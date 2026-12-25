"use client";

import { Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import {
  canAssignRole,
  canRemoveMember,
  canWorkspace,
  createInvitationSchema,
  WORKSPACE_ROLES,
  type CreatedInvitation,
  type MemberSummary,
  type WorkspaceRole,
  type WorkspaceSummary,
} from "@stackframe/shared";
import { CopyField, JoinLinkCard, WaitingList } from "@/components/app/waiting-room";
import { PageHeader } from "@/components/app/workspace-shell";
import { ErrorState, formatDate, timeAgo, UserAvatar } from "@/components/common";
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
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiRequestError } from "@/lib/api";
import { useChangeRole, useInvitations, useInvite, useMe, useMembers, useRemoveMember, useRevokeInvitation } from "@/lib/queries";
import { useCurrentWorkspace } from "@/lib/use-current-workspace";

const ROLE_LABEL: Record<WorkspaceRole, string> = { OWNER: "Owner", ADMIN: "Admin", EDITOR: "Editor", VIEWER: "Viewer" };
const ROLE_HINT: Record<WorkspaceRole, string> = {
  OWNER: "Everything, including deleting the workspace",
  ADMIN: "Manage members and every board",
  EDITOR: "Create and edit boards",
  VIEWER: "View boards and comment",
};

function InviteForm({ workspace }: { workspace: WorkspaceSummary }) {
  const invite = useInvite(workspace.id);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Exclude<WorkspaceRole, "OWNER">>("EDITOR");
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedInvitation | null>(null);
  const roles = ["EDITOR", "VIEWER", "ADMIN"] as const;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createInvitationSchema.safeParse({ email, role });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid email address");
      return;
    }
    try {
      setCreated(await invite.mutateAsync(parsed.data));
      setEmail("");
      setError(null);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Couldn't create the invitation.");
    }
  };

  return (
    <section className="rounded-[10px] border border-rule bg-surface p-4" aria-labelledby="invite-heading">
      <h2 id="invite-heading" className="text-[15px] font-semibold text-ink">
        Invite by email
      </h2>
      <p className="mt-0.5 text-[13px] text-graphite">
        Stackframe creates a private invitation link for this email address. Send it to them however you like. It expires in 7 days.
      </p>
      <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-2">
        <div className="flex min-w-56 flex-1 flex-col gap-1.5">
          <Label htmlFor="invite-email">Email</Label>
          <Input
            id="invite-email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
            placeholder="ada@example.com"
            aria-invalid={Boolean(error)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="invite-role">Role</Label>
          <Select value={role} onValueChange={(v) => setRole(v as typeof role)}>
            <SelectTrigger id="invite-role" className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {roles.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLE_LABEL[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" disabled={invite.isPending} data-testid="create-invitation">
          <Mail />
          {invite.isPending ? "Creating…" : "Create invitation"}
        </Button>
      </form>
      <p className="mt-2 text-[12px] text-pencil">{ROLE_HINT[role]}.</p>
      {error && <p className="mt-2 text-[13px] text-destructive">{error}</p>}
      {created && (
        <div className="mt-4 space-y-2 rounded-[8px] border border-marker-deep/40 bg-marker-soft p-3" data-testid="invitation-link">
          <p className="text-[13px] text-ink">
            Invitation for <span className="font-semibold">{created.email}</span> is ready. Only someone signed in with that email can use it.
          </p>
          <CopyField value={created.url} label="Invitation link" />
        </div>
      )}
    </section>
  );
}

function MemberRow({ member, workspace, meId }: { member: MemberSummary; workspace: WorkspaceSummary; meId: string | undefined }) {
  const changeRole = useChangeRole(workspace.id);
  const remove = useRemoveMember(workspace.id);
  const router = useRouter();
  const isSelf = member.userId === meId;
  const assignable = WORKSPACE_ROLES.filter((r) => r === member.role || canAssignRole(workspace.role, member.role, r));
  const editable = !isSelf && assignable.length > 1;
  const removable = canRemoveMember(workspace.role, member.role, isSelf);

  return (
    <li className="flex flex-wrap items-center gap-3 py-3" data-testid="member-row">
      <span className="relative shrink-0">
        <UserAvatar user={member.user} size={32} />
        {member.online && (
          <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-surface bg-success" aria-hidden="true" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-medium text-ink">
          {member.user.name}
          {isSelf && <span className="font-normal text-graphite"> (you)</span>}
        </p>
        <p className="truncate text-[12.5px] text-graphite">
          {member.user.email} · joined {formatDate(member.joinedAt)}
        </p>
        <p className="truncate text-[12.5px] text-graphite" data-testid="member-presence">
          {member.online ? (
            <span className="font-medium text-success">Online now</span>
          ) : member.lastActiveAt ? (
            `Last active ${timeAgo(member.lastActiveAt)}`
          ) : (
            "Offline"
          )}
        </p>
      </div>
      {editable ? (
        <Select
          value={member.role}
          onValueChange={(v) =>
            changeRole.mutate(
              { userId: member.userId, role: v as WorkspaceRole },
              {
                onSuccess: () => toast.success(`${member.user.name} is now ${ROLE_LABEL[v as WorkspaceRole].toLowerCase()}`),
                onError: (e) => toast.error(e.message),
              },
            )
          }
        >
          <SelectTrigger size="sm" className="w-32" aria-label={`Role for ${member.user.name}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {assignable.map((r) => (
              <SelectItem key={r} value={r}>
                {ROLE_LABEL[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <span className="w-32 text-[13px] text-graphite">{ROLE_LABEL[member.role]}</span>
      )}
      {removable ? (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="sm" className="text-graphite hover:text-destructive">
              {isSelf ? "Leave" : "Remove"}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{isSelf ? `Leave ${workspace.name}?` : `Remove ${member.user.name}?`}</AlertDialogTitle>
              <AlertDialogDescription>
                {isSelf
                  ? "You'll lose access to its boards. You'll need a new invitation to come back."
                  : "They lose access to every board in this workspace straight away. Their comments and decision records stay."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-white hover:bg-destructive/90"
                onClick={() =>
                  remove.mutate(member.userId, {
                    onSuccess: () => (isSelf ? router.replace("/app") : toast.success(`Removed ${member.user.name}`)),
                    onError: (e) => toast.error(e.message),
                  })
                }
              >
                {isSelf ? "Leave workspace" : "Remove member"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : (
        <span className="w-[66px]" />
      )}
    </li>
  );
}

function PendingInvitations({ workspace }: { workspace: WorkspaceSummary }) {
  const invitations = useInvitations(workspace.id, true);
  const revoke = useRevokeInvitation(workspace.id);
  if (invitations.isLoading) return <Skeleton className="h-16" />;
  if (invitations.error) return <ErrorState error={invitations.error} onRetry={() => invitations.refetch()} />;
  if (!invitations.data?.length) return <p className="text-[13px] text-graphite">No pending invitations.</p>;
  return (
    <ul className="divide-y divide-rule">
      {invitations.data.map((inv) => (
        <li key={inv.id} className="flex flex-wrap items-center gap-3 py-2.5" data-testid="pending-invitation">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] text-ink">{inv.email}</p>
            <p className="text-[12px] text-graphite">
              {ROLE_LABEL[inv.role]} · invited by {inv.invitedBy.name} · expires {formatDate(inv.expiresAt)}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="text-graphite"
            onClick={() => revoke.mutate(inv.id, { onSuccess: () => toast.success(`Revoked invitation for ${inv.email}`), onError: (e) => toast.error(e.message) })}
          >
            Revoke
          </Button>
        </li>
      ))}
    </ul>
  );
}

export default function MembersPage() {
  const workspace = useCurrentWorkspace();
  const members = useMembers(workspace.id);
  const me = useMe();
  const canInvite = canWorkspace(workspace.role, "members.invite");

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-5 py-8 sm:px-8 lg:py-10">
      <PageHeader title="Members" description="Roles apply to every board in the workspace. Private boards can limit access further." />
      {canInvite && (
        <>
          <JoinLinkCard workspace={workspace} />
          <section aria-labelledby="waiting-heading" className="space-y-2">
            <h2 id="waiting-heading" className="text-[15px] font-semibold text-ink">
              Waiting to join
            </h2>
            <WaitingList workspace={workspace} />
          </section>
          <InviteForm workspace={workspace} />
        </>
      )}
      <section aria-labelledby="members-heading">
        <h2 id="members-heading" className="text-[15px] font-semibold text-ink">
          {members.data
            ? `${members.data.length} member${members.data.length === 1 ? "" : "s"} · ${members.data.filter((m) => m.online).length} online`
            : "Members"}
        </h2>
        {members.isLoading && <Skeleton className="mt-3 h-24" />}
        {members.error && <ErrorState error={members.error} onRetry={() => members.refetch()} />}
        <ul className="divide-y divide-rule">
          {members.data?.map((m) => (
            <MemberRow key={m.userId} member={m} workspace={workspace} meId={me.data?.user.id} />
          ))}
        </ul>
      </section>
      {canInvite && (
        <section aria-labelledby="pending-heading" className="space-y-2">
          <h2 id="pending-heading" className="text-[15px] font-semibold text-ink">
            Pending invitations
          </h2>
          <PendingInvitations workspace={workspace} />
        </section>
      )}
    </div>
  );
}
