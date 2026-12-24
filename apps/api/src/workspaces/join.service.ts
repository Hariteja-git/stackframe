import { randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { UserProfile } from "@stackframe/database";
import {
  canAssignRole,
  type JoinLink,
  type JoinLinkPreview,
  type MyJoinRequest,
  type PendingJoinRequest,
  type WorkspaceRole,
} from "@stackframe/shared";
import { ENV, type Env } from "../config/env.js";
import { errors } from "../common/errors.js";
import { userSelect, userSummary } from "../common/serialize.js";
import { AccessService } from "../access/access.service.js";
import { ActivityService } from "../activity/activity.service.js";
import { PrismaService } from "../prisma/prisma.service.js";

/**
 * Join links work like a meeting link with a waiting room: anyone holding the
 * link can ask to join, and an owner or admin admits or denies them. Holding
 * the link never grants access by itself.
 */
@Injectable()
export class JoinService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly activity: ActivityService,
  ) {}

  private url(token: string | null): string | null {
    return token ? `${this.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/join/${token}` : null;
  }

  async getLink(userId: string, workspaceId: string): Promise<JoinLink> {
    const { workspace } = await this.access.requireWorkspace(userId, workspaceId, "members.invite");
    return { url: this.url(workspace.joinToken) };
  }

  /** Turning the link on always issues a new token, so an old, leaked link stays dead. */
  async setLink(userId: string, workspaceId: string, enabled: boolean): Promise<JoinLink> {
    await this.access.requireWorkspace(userId, workspaceId, "members.invite");
    const updated = await this.prisma.client.workspace.update({
      where: { id: workspaceId },
      data: { joinToken: enabled ? randomBytes(24).toString("base64url") : null },
      select: { joinToken: true },
    });
    return { url: this.url(updated.joinToken) };
  }

  private async workspaceForToken(token: string) {
    const workspace = await this.prisma.client.workspace.findUnique({
      where: { joinToken: token },
      select: { id: true, name: true },
    });
    if (!workspace) throw errors.notFound("Join link");
    return workspace;
  }

  async preview(token: string): Promise<JoinLinkPreview> {
    const workspace = await this.workspaceForToken(token);
    return { workspaceName: workspace.name };
  }

  /** Puts the caller in the waiting room (or tells them they're already in). */
  async request(user: UserProfile, token: string, boardId: string | undefined): Promise<MyJoinRequest> {
    const workspace = await this.workspaceForToken(token);
    // A board id from the URL is only remembered if it really belongs to this workspace.
    const board = boardId
      ? await this.prisma.client.board.findFirst({ where: { id: boardId, workspaceId: workspace.id }, select: { id: true } })
      : null;

    const member = await this.prisma.client.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: user.id } },
    });
    if (member) {
      return { id: "", status: "MEMBER", workspaceName: workspace.name, workspaceId: workspace.id, boardId: board?.id ?? null };
    }

    const existing = await this.prisma.client.joinRequest.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: user.id } },
    });
    // Asking again after being denied puts you back in the waiting room, as in a meeting.
    const request = await this.prisma.client.joinRequest.upsert({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: user.id } },
      create: { workspaceId: workspace.id, userId: user.id, boardId: board?.id ?? null },
      update: {
        boardId: board?.id ?? null,
        ...(existing?.status === "PENDING" ? {} : { status: "PENDING", decidedAt: null, decidedById: null }),
      },
    });

    if (existing?.status !== "PENDING") {
      const admins = await this.prisma.client.workspaceMember.findMany({
        where: { workspaceId: workspace.id, role: { in: ["OWNER", "ADMIN"] } },
        select: { userId: true },
      });
      await this.activity.notify(
        admins.map((a) => ({
          userId: a.userId,
          workspaceId: workspace.id,
          type: "join_requested" as const,
          title: `${user.name} is waiting to join ${workspace.name}`,
          body: "Let them in or deny the request from Members.",
          href: `/app/${workspace.id}/members`,
        })),
      );
    }
    return this.toMine(request.id, user.id);
  }

  /** The requester checks their own place in the waiting room. Nobody else's request is visible. */
  async mine(userId: string, requestId: string): Promise<MyJoinRequest> {
    return this.toMine(requestId, userId);
  }

  private async toMine(requestId: string, userId: string): Promise<MyJoinRequest> {
    const request = await this.prisma.client.joinRequest.findFirst({
      where: { id: requestId, userId },
      include: { workspace: { select: { name: true } } },
    });
    if (!request) throw errors.notFound("Join request");
    const admitted = request.status === "ADMITTED";
    return {
      id: request.id,
      status: request.status,
      workspaceName: request.workspace.name,
      workspaceId: admitted ? request.workspaceId : null,
      boardId: admitted ? request.boardId : null,
    };
  }

  async pending(userId: string, workspaceId: string): Promise<PendingJoinRequest[]> {
    await this.access.requireWorkspace(userId, workspaceId, "members.invite");
    const requests = await this.prisma.client.joinRequest.findMany({
      where: { workspaceId, status: "PENDING" },
      include: { user: { select: userSelect }, board: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    });
    return requests.map((r) => ({
      id: r.id,
      user: userSummary(r.user),
      boardName: r.board?.name ?? null,
      createdAt: r.updatedAt.toISOString(),
    }));
  }

  async admit(actor: UserProfile, workspaceId: string, requestId: string, role: Exclude<WorkspaceRole, "OWNER">): Promise<void> {
    const access = await this.access.requireWorkspace(actor.id, workspaceId, "members.invite");
    if (!canAssignRole(access.role, "VIEWER", role)) throw errors.forbidden("You can't give that role.");

    await this.prisma.client.$transaction(async (tx) => {
      const request = await tx.joinRequest.findFirst({
        where: { id: requestId, workspaceId },
        include: { board: { select: { id: true, visibility: true } } },
      });
      if (!request) throw errors.notFound("Join request");
      // Claim atomically so two admins clicking at once can't both admit.
      const claimed = await tx.joinRequest.updateMany({
        where: { id: request.id, status: "PENDING" },
        data: { status: "ADMITTED", decidedById: actor.id, decidedAt: new Date() },
      });
      if (claimed.count === 0) throw errors.conflict("Someone already answered this request.");

      const existing = await tx.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId, userId: request.userId } },
      });
      if (!existing) {
        await tx.workspaceMember.create({ data: { workspaceId, userId: request.userId, role } });
        await this.activity.record({ workspaceId, actorId: request.userId, type: "member.joined", meta: { role } }, tx);
      }
      // A link to a private board should open that board for the person admitted.
      if (request.board?.visibility === "PRIVATE" && role !== "ADMIN") {
        await tx.boardPermission.upsert({
          where: { boardId_userId: { boardId: request.board.id, userId: request.userId } },
          create: { boardId: request.board.id, userId: request.userId, role: role === "EDITOR" ? "EDITOR" : "VIEWER" },
          update: {},
        });
      }
      await this.activity.notify(
        [
          {
            userId: request.userId,
            workspaceId,
            type: "join_admitted",
            title: `You're in ${access.workspace.name}`,
            body: `${actor.name} let you in as ${role.toLowerCase()}.`,
            href: request.board ? `/app/${workspaceId}/boards/${request.board.id}` : `/app/${workspaceId}`,
          },
        ],
        tx,
      );
    });
  }

  async deny(actor: UserProfile, workspaceId: string, requestId: string): Promise<void> {
    await this.access.requireWorkspace(actor.id, workspaceId, "members.invite");
    const result = await this.prisma.client.joinRequest.updateMany({
      where: { id: requestId, workspaceId, status: "PENDING" },
      data: { status: "DENIED", decidedById: actor.id, decidedAt: new Date() },
    });
    if (result.count === 0) {
      const exists = await this.prisma.client.joinRequest.findFirst({ where: { id: requestId, workspaceId }, select: { id: true } });
      if (!exists) throw errors.notFound("Join request");
      throw errors.conflict("Someone already answered this request.");
    }
  }
}
