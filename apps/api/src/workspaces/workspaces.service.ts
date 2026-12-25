import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { UserProfile } from "@stackframe/database";
import {
  canAssignRole,
  canRemoveMember,
  type CreateInvitationInput,
  type CreateWorkspaceInput,
  type CreatedInvitation,
  type InvitationPreview,
  type InvitationSummary,
  type MemberSummary,
  type WorkspaceRole,
  type WorkspaceSummary,
} from "@stackframe/shared";
import { ENV, type Env } from "../config/env.js";
import { errors } from "../common/errors.js";
import { userSelect, userSummary } from "../common/serialize.js";
import { AccessService } from "../access/access.service.js";
import { ActivityService } from "../activity/activity.service.js";
import { LiveblocksService } from "../liveblocks/liveblocks.service.js";
import { PrismaService } from "../prisma/prisma.service.js";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** An open tab sends a heartbeat every 45 seconds; two missed beats and the member shows as offline. */
export const PRESENCE_WINDOW_MS = 100_000;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "workspace"}-${randomBytes(3).toString("hex")}`;
}

@Injectable()
export class WorkspacesService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly activity: ActivityService,
    private readonly liveblocks: LiveblocksService,
  ) {}

  async listForUser(userId: string): Promise<WorkspaceSummary[]> {
    const memberships = await this.prisma.client.workspaceMember.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      include: { workspace: { include: { _count: { select: { members: true, boards: true } } } } },
    });
    const online = memberships.length
      ? await this.prisma.client.workspaceMember.groupBy({
          by: ["workspaceId"],
          where: { workspaceId: { in: memberships.map((m) => m.workspaceId) }, user: { onlineUntil: { gt: new Date() } } },
          _count: { _all: true },
        })
      : [];
    const onlineBy = new Map(online.map((o) => [o.workspaceId, o._count._all]));
    return memberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      slug: m.workspace.slug,
      type: m.workspace.type,
      role: m.role,
      memberCount: m.workspace._count.members,
      onlineCount: onlineBy.get(m.workspaceId) ?? 0,
      boardCount: m.workspace._count.boards,
      createdAt: m.workspace.createdAt.toISOString(),
    }));
  }

  async get(userId: string, workspaceId: string): Promise<WorkspaceSummary> {
    await this.access.requireWorkspace(userId, workspaceId, "workspace.view");
    const all = await this.listForUser(userId);
    const found = all.find((w) => w.id === workspaceId);
    if (!found) throw errors.notFound("Workspace");
    return found;
  }

  async create(user: UserProfile, input: CreateWorkspaceInput): Promise<WorkspaceSummary> {
    const workspace = await this.prisma.client.$transaction(async (tx) => {
      const ws = await tx.workspace.create({
        data: {
          name: input.name,
          type: input.type,
          slug: slugify(input.name),
          createdById: user.id,
          members: { create: { userId: user.id, role: "OWNER" } },
        },
      });
      await this.activity.record(
        { workspaceId: ws.id, actorId: user.id, type: "workspace.created", meta: { name: ws.name } },
        tx,
      );
      return ws;
    });
    return this.get(user.id, workspace.id);
  }

  async rename(userId: string, workspaceId: string, name: string): Promise<WorkspaceSummary> {
    await this.access.requireWorkspace(userId, workspaceId, "workspace.rename");
    await this.prisma.client.workspace.update({ where: { id: workspaceId }, data: { name } });
    return this.get(userId, workspaceId);
  }

  async remove(userId: string, workspaceId: string, confirmName: string): Promise<void> {
    const { workspace } = await this.access.requireWorkspace(userId, workspaceId, "workspace.delete");
    if (confirmName.trim() !== workspace.name) {
      throw errors.badRequest("Type the workspace name exactly to confirm deletion.");
    }
    const boards = await this.prisma.client.board.findMany({ where: { workspaceId }, select: { id: true } });
    await this.prisma.client.workspace.delete({ where: { id: workspaceId } });
    await Promise.all(boards.map((b) => this.liveblocks.deleteRoom(b.id)));
  }

  // ── Members ────────────────────────────────────────────────────────────────

  async members(userId: string, workspaceId: string): Promise<MemberSummary[]> {
    await this.access.requireWorkspace(userId, workspaceId, "members.view");
    const rows = await this.prisma.client.workspaceMember.findMany({
      where: { workspaceId },
      include: { user: { select: { ...userSelect, lastSeenAt: true, onlineUntil: true } } },
    });
    const now = Date.now();
    const rank: Record<WorkspaceRole, number> = { OWNER: 0, ADMIN: 1, EDITOR: 2, VIEWER: 3 };
    return rows
      .sort((a, b) => rank[a.role] - rank[b.role] || a.user.name.localeCompare(b.user.name))
      .map((m) => ({
        userId: m.userId,
        role: m.role,
        joinedAt: m.createdAt.toISOString(),
        user: userSummary(m.user),
        online: (m.user.onlineUntil?.getTime() ?? 0) > now,
        lastActiveAt: m.user.lastSeenAt?.toISOString() ?? null,
      }));
  }

  // ── Presence ───────────────────────────────────────────────────────────────

  /** Heartbeat from an open app tab: marks the caller online for the presence window. */
  async heartbeat(userId: string): Promise<void> {
    const now = new Date();
    await this.prisma.client.userProfile.update({
      where: { id: userId },
      data: { lastSeenAt: now, onlineUntil: new Date(now.getTime() + PRESENCE_WINDOW_MS) },
    });
  }

  /** Signing out ends presence straight away instead of waiting for the window to lapse. */
  async goOffline(userId: string): Promise<void> {
    await this.prisma.client.userProfile.update({ where: { id: userId }, data: { onlineUntil: null } });
  }

  async changeRole(actor: UserProfile, workspaceId: string, targetUserId: string, nextRole: WorkspaceRole): Promise<MemberSummary[]> {
    const { role: actorRole, workspace } = await this.access.requireWorkspace(actor.id, workspaceId, "members.changeRole");
    await this.prisma.client.$transaction(async (tx) => {
      const target = await tx.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
        include: { user: { select: { name: true } } },
      });
      if (!target) throw errors.notFound("Member");
      if (target.role === nextRole) return;
      if (!canAssignRole(actorRole, target.role, nextRole)) throw errors.forbidden("Only owners can change ownership.");
      if (target.role === "OWNER") {
        const owners = await tx.workspaceMember.count({ where: { workspaceId, role: "OWNER" } });
        if (owners <= 1) throw errors.conflict("A workspace needs at least one owner. Make someone else an owner first.");
      }
      await tx.workspaceMember.update({ where: { id: target.id }, data: { role: nextRole } });
      await this.activity.record(
        {
          workspaceId,
          actorId: actor.id,
          type: "member.role_changed",
          meta: { member: target.user.name, from: target.role, to: nextRole, workspace: workspace.name },
        },
        tx,
      );
    });
    return this.members(actor.id, workspaceId);
  }

  async removeMember(actor: UserProfile, workspaceId: string, targetUserId: string): Promise<void> {
    const actorRole = await this.access.workspaceRole(actor.id, workspaceId);
    if (!actorRole) throw errors.notFound("Workspace");
    await this.prisma.client.$transaction(async (tx) => {
      const target = await tx.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
        include: { user: { select: { name: true } } },
      });
      if (!target) throw errors.notFound("Member");
      const isSelf = targetUserId === actor.id;
      if (!canRemoveMember(actorRole, target.role, isSelf)) {
        throw isSelf
          ? errors.conflict("Owners can't leave their workspace. Transfer ownership first.")
          : errors.forbidden();
      }
      await tx.workspaceMember.delete({ where: { id: target.id } });
      // Board-level grants are meaningless without membership; drop them too.
      await tx.boardPermission.deleteMany({ where: { userId: targetUserId, board: { workspaceId } } });
      await this.activity.record(
        { workspaceId, actorId: actor.id, type: "member.removed", meta: { member: target.user.name, left: isSelf } },
        tx,
      );
    });
  }

  // ── Invitations ────────────────────────────────────────────────────────────

  async invitations(userId: string, workspaceId: string): Promise<InvitationSummary[]> {
    await this.access.requireWorkspace(userId, workspaceId, "members.invite");
    const rows = await this.prisma.client.invitation.findMany({
      where: { workspaceId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      include: { invitedBy: { select: userSelect } },
    });
    return rows.map((i) => ({
      id: i.id,
      email: i.email,
      role: i.role,
      createdAt: i.createdAt.toISOString(),
      expiresAt: i.expiresAt.toISOString(),
      invitedBy: userSummary(i.invitedBy),
    }));
  }

  async invite(actor: UserProfile, workspaceId: string, input: CreateInvitationInput): Promise<CreatedInvitation> {
    await this.access.requireWorkspace(actor.id, workspaceId, "members.invite");

    const alreadyMember = await this.prisma.client.workspaceMember.findFirst({
      where: { workspaceId, user: { email: input.email } },
    });
    if (alreadyMember) throw errors.conflict(`${input.email} is already a member of this workspace.`);

    const token = randomBytes(32).toString("base64url");
    const invitation = await this.prisma.client.$transaction(async (tx) => {
      // Re-inviting replaces any pending invitation for the same address.
      await tx.invitation.updateMany({
        where: { workspaceId, email: input.email, acceptedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return tx.invitation.create({
        data: {
          workspaceId,
          email: input.email,
          role: input.role,
          tokenHash: hashToken(token),
          invitedById: actor.id,
          expiresAt: new Date(Date.now() + INVITE_TTL_MS),
        },
      });
    });
    return {
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      createdAt: invitation.createdAt.toISOString(),
      expiresAt: invitation.expiresAt.toISOString(),
      invitedBy: userSummary(actor),
      url: `${this.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/invite/${token}`,
    };
  }

  async revokeInvitation(userId: string, workspaceId: string, invitationId: string): Promise<void> {
    await this.access.requireWorkspace(userId, workspaceId, "members.invite");
    const result = await this.prisma.client.invitation.updateMany({
      where: { id: invitationId, workspaceId, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (result.count === 0) throw errors.notFound("Invitation");
  }

  async previewInvitation(token: string): Promise<InvitationPreview> {
    const invitation = await this.prisma.client.invitation.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { workspace: { select: { name: true } }, invitedBy: { select: { name: true } } },
    });
    if (!invitation || invitation.revokedAt) throw errors.notFound("Invitation");
    return {
      workspaceName: invitation.workspace.name,
      role: invitation.role,
      email: invitation.email,
      invitedBy: invitation.invitedBy.name,
      expired: invitation.expiresAt.getTime() < Date.now(),
      accepted: invitation.acceptedAt !== null,
    };
  }

  async acceptInvitation(user: UserProfile, token: string): Promise<{ workspaceId: string }> {
    return this.prisma.client.$transaction(async (tx) => {
      const invitation = await tx.invitation.findUnique({
        where: { tokenHash: hashToken(token) },
        include: { workspace: { select: { name: true } } },
      });
      if (!invitation || invitation.revokedAt) throw errors.notFound("Invitation");
      if (invitation.acceptedAt) {
        if (invitation.acceptedById === user.id) return { workspaceId: invitation.workspaceId };
        throw errors.gone("This invitation has already been used.");
      }
      if (invitation.expiresAt.getTime() < Date.now()) throw errors.gone("This invitation has expired. Ask for a new one.");
      if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
        throw errors.forbidden(`This invitation was sent to ${invitation.email}. Sign in with that address to accept it.`);
      }
      // Claim atomically so a token can never be accepted twice.
      const claimed = await tx.invitation.updateMany({
        where: { id: invitation.id, acceptedAt: null },
        data: { acceptedAt: new Date(), acceptedById: user.id },
      });
      if (claimed.count === 0) throw errors.gone("This invitation has already been used.");

      const existing = await tx.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId: invitation.workspaceId, userId: user.id } },
      });
      if (!existing) {
        await tx.workspaceMember.create({
          data: { workspaceId: invitation.workspaceId, userId: user.id, role: invitation.role },
        });
        await this.activity.record(
          { workspaceId: invitation.workspaceId, actorId: user.id, type: "member.joined", meta: { role: invitation.role } },
          tx,
        );
        await this.activity.notify(
          [
            {
              userId: invitation.invitedById,
              workspaceId: invitation.workspaceId,
              type: "invitation_accepted",
              title: `${user.name} joined ${invitation.workspace.name}`,
              body: `They accepted your invitation as ${invitation.role.toLowerCase()}.`,
              href: `/app/${invitation.workspaceId}/members`,
            },
          ],
          tx,
        );
      }
      return { workspaceId: invitation.workspaceId };
    });
  }
}
