import { Injectable } from "@nestjs/common";
import type { Prisma } from "@stackframe/database";
import type { ActivitySummary, ActivityType, NotificationSummary, NotificationType } from "@stackframe/shared";
import { PrismaService } from "../prisma/prisma.service.js";
import { userSelect, userSummary } from "../common/serialize.js";

type Tx = Prisma.TransactionClient;

export interface RecordActivity {
  workspaceId: string;
  actorId: string;
  type: ActivityType;
  boardId?: string | null;
  meta?: Record<string, string | number | boolean | null>;
}

export interface Notify {
  userId: string;
  workspaceId?: string | null;
  type: NotificationType;
  title: string;
  body?: string;
  href?: string | null;
}

@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  record(input: RecordActivity, tx: Tx = this.prisma.client) {
    return tx.activity.create({
      data: {
        workspaceId: input.workspaceId,
        actorId: input.actorId,
        type: input.type,
        boardId: input.boardId ?? null,
        meta: input.meta ?? {},
      },
    });
  }

  async notify(items: Notify[], tx: Tx = this.prisma.client): Promise<void> {
    if (items.length === 0) return;
    await tx.notification.createMany({
      data: items.map((n) => ({
        userId: n.userId,
        workspaceId: n.workspaceId ?? null,
        type: n.type,
        title: n.title,
        body: n.body ?? "",
        href: n.href ?? null,
      })),
    });
  }

  /**
   * Workspace activity, filtered to boards the viewer can see: events on private
   * boards are only visible to people with access to that board.
   */
  async listForWorkspace(workspaceId: string, visibleBoardIds: Set<string>, limit = 30): Promise<ActivitySummary[]> {
    const rows = await this.prisma.client.activity.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: limit * 2,
      include: { actor: { select: userSelect }, board: { select: { id: true, name: true } } },
    });
    return rows
      .filter((r) => !r.boardId || visibleBoardIds.has(r.boardId))
      .slice(0, limit)
      .map((r) => ({
        id: r.id,
        type: r.type as ActivityType,
        actor: userSummary(r.actor),
        boardId: r.board?.id ?? null,
        boardName: r.board?.name ?? ((r.meta as Record<string, unknown>)?.boardName as string | undefined) ?? null,
        meta: (r.meta ?? {}) as Record<string, unknown>,
        createdAt: r.createdAt.toISOString(),
      }));
  }

  async listNotifications(userId: string): Promise<{ items: NotificationSummary[]; unread: number }> {
    const [items, unread] = await Promise.all([
      this.prisma.client.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      this.prisma.client.notification.count({ where: { userId, readAt: null } }),
    ]);
    return {
      unread,
      items: items.map((n) => ({
        id: n.id,
        type: n.type as NotificationType,
        title: n.title,
        body: n.body,
        href: n.href,
        read: n.readAt !== null,
        createdAt: n.createdAt.toISOString(),
      })),
    };
  }

  async markRead(userId: string, ids: string[] | "all"): Promise<void> {
    await this.prisma.client.notification.updateMany({
      where: { userId, readAt: null, ...(ids === "all" ? {} : { id: { in: ids } }) },
      data: { readAt: new Date() },
    });
  }
}
