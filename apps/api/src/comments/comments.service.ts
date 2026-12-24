import { Injectable } from "@nestjs/common";
import type { UserProfile } from "@stackframe/database";
import { extractMentions, type CommentSummary, type CreateCommentInput } from "@stackframe/shared";
import { errors } from "../common/errors.js";
import { userSelect, userSummary } from "../common/serialize.js";
import { AccessService } from "../access/access.service.js";
import { ActivityService, type Notify } from "../activity/activity.service.js";
import { LiveblocksService } from "../liveblocks/liveblocks.service.js";
import { PrismaService } from "../prisma/prisma.service.js";

const include = {
  author: { select: userSelect },
  replies: { orderBy: { createdAt: "asc" as const }, include: { author: { select: userSelect } } },
};

type CommentRow = Awaited<ReturnType<CommentsService["findRow"]>>;

function plain(body: string): string {
  return body.replace(/@\[([^\]]+)\]\([^)]+\)/g, "@$1").slice(0, 140);
}

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly activity: ActivityService,
    private readonly liveblocks: LiveblocksService,
  ) {}

  private findRow(id: string) {
    return this.prisma.client.comment.findUnique({ where: { id }, include });
  }

  private toSummary(row: NonNullable<CommentRow>): CommentSummary {
    return {
      id: row.id,
      boardId: row.boardId,
      nodeId: row.nodeId,
      body: row.body,
      resolved: row.resolvedAt !== null,
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
      author: userSummary(row.author),
      replies: row.replies.map((r) => ({ id: r.id, body: r.body, author: userSummary(r.author), createdAt: r.createdAt.toISOString() })),
      createdAt: row.createdAt.toISOString(),
    };
  }

  async list(user: UserProfile, boardId: string): Promise<CommentSummary[]> {
    await this.access.requireBoard(user.id, boardId, "board.view");
    const rows = await this.prisma.client.comment.findMany({ where: { boardId }, orderBy: { createdAt: "desc" }, include });
    return rows.map((r) => this.toSummary(r));
  }

  /** Mentioned users are notified only if they can actually open the board. */
  private async mentionNotifications(
    author: UserProfile,
    boardId: string,
    workspaceId: string,
    boardName: string,
    body: string,
    skip: Set<string>,
  ): Promise<Notify[]> {
    const mentioned = extractMentions(body).filter((id) => id !== author.id && !skip.has(id));
    const out: Notify[] = [];
    for (const userId of mentioned) {
      if (await this.access.boardAccess(userId, boardId)) {
        out.push({
          userId,
          workspaceId,
          type: "mention",
          title: `${author.name} mentioned you on ${boardName}`,
          body: plain(body),
          href: `/app/${workspaceId}/boards/${boardId}?panel=comments`,
        });
      }
    }
    return out;
  }

  async create(user: UserProfile, boardId: string, input: CreateCommentInput): Promise<CommentSummary> {
    const access = await this.access.requireBoard(user.id, boardId, "board.comment");
    const id = await this.prisma.client.$transaction(async (tx) => {
      const comment = await tx.comment.create({
        data: { boardId, nodeId: input.nodeId ?? null, body: input.body, authorId: user.id },
      });
      await this.activity.record(
        { workspaceId: access.workspace.id, actorId: user.id, boardId, type: "comment.created", meta: { boardName: access.board.name } },
        tx,
      );
      await this.activity.notify(
        await this.mentionNotifications(user, boardId, access.workspace.id, access.board.name, input.body, new Set()),
        tx,
      );
      return comment.id;
    });
    await this.liveblocks.broadcast(boardId, { type: "comments.changed" });
    return this.toSummary((await this.findRow(id))!);
  }

  private async requireComment(user: UserProfile, commentId: string) {
    const comment = await this.prisma.client.comment.findUnique({ where: { id: commentId } });
    if (!comment) throw errors.notFound("Comment");
    const access = await this.access.requireBoard(user.id, comment.boardId, "board.comment");
    return { comment, access };
  }

  async reply(user: UserProfile, commentId: string, body: string): Promise<CommentSummary> {
    const { comment, access } = await this.requireComment(user, commentId);
    await this.prisma.client.$transaction(async (tx) => {
      await tx.commentReply.create({ data: { commentId, body, authorId: user.id } });
      const notifications: Notify[] = [];
      if (comment.authorId !== user.id) {
        notifications.push({
          userId: comment.authorId,
          workspaceId: access.workspace.id,
          type: "comment_reply",
          title: `${user.name} replied on ${access.board.name}`,
          body: plain(body),
          href: `/app/${access.workspace.id}/boards/${comment.boardId}?panel=comments`,
        });
      }
      notifications.push(
        ...(await this.mentionNotifications(user, comment.boardId, access.workspace.id, access.board.name, body, new Set([comment.authorId]))),
      );
      await this.activity.notify(notifications, tx);
    });
    await this.liveblocks.broadcast(comment.boardId, { type: "comments.changed" });
    return this.toSummary((await this.findRow(commentId))!);
  }

  async setResolved(user: UserProfile, commentId: string, resolved: boolean): Promise<CommentSummary> {
    const { comment, access } = await this.requireComment(user, commentId);
    if (comment.authorId !== user.id && access.role !== "EDITOR") {
      throw errors.forbidden("Only the author or an editor can resolve this thread.");
    }
    await this.prisma.client.comment.update({
      where: { id: commentId },
      data: resolved ? { resolvedAt: new Date(), resolvedById: user.id } : { resolvedAt: null, resolvedById: null },
    });
    await this.liveblocks.broadcast(comment.boardId, { type: "comments.changed" });
    return this.toSummary((await this.findRow(commentId))!);
  }

  async remove(user: UserProfile, commentId: string): Promise<void> {
    const { comment, access } = await this.requireComment(user, commentId);
    if (comment.authorId !== user.id && access.role !== "EDITOR") {
      throw errors.forbidden("Only the author or an editor can delete this thread.");
    }
    await this.prisma.client.comment.delete({ where: { id: commentId } });
    await this.liveblocks.broadcast(comment.boardId, { type: "comments.changed" });
  }
}
