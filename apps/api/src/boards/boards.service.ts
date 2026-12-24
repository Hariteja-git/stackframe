import { randomBytes } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { Board, Prisma, UserProfile } from "@stackframe/database";
import {
  boardDocumentSchema,
  diffDocuments,
  EMPTY_DOCUMENT,
  resolveBoardRole,
  workspaceRoleAtLeast,
  type BoardDetail,
  type BoardDocument,
  type BoardPermissionSummary,
  type BoardRole,
  type BoardSummary,
  type CreateBoardInput,
  type CreateSnapshotInput,
  type SharedBoard,
  type SnapshotDetail,
  type SnapshotSummary,
  type UpdateBoardInput,
} from "@stackframe/shared";
import { ENV, type Env } from "../config/env.js";
import { errors } from "../common/errors.js";
import { userSelect, userSummary } from "../common/serialize.js";
import { AccessService, type BoardAccess } from "../access/access.service.js";
import { ActivityService } from "../activity/activity.service.js";
import { LiveblocksService } from "../liveblocks/liveblocks.service.js";
import { PrismaService } from "../prisma/prisma.service.js";

type BoardWithCreator = Board & { createdBy: { id: string; name: string; email: string; imageUrl: string | null } };

/** Board documents are validated JSON; this converts the typed value for Prisma's Json columns. */
export const toJson = (doc: BoardDocument): Prisma.InputJsonValue => doc as unknown as Prisma.InputJsonValue;

/** Parses a stored document defensively; corrupt JSON degrades to an empty board instead of crashing. */
export function readDocument(value: Prisma.JsonValue): BoardDocument {
  const parsed = boardDocumentSchema.safeParse(value);
  return parsed.success ? parsed.data : EMPTY_DOCUMENT;
}

@Injectable()
export class BoardsService {
  private readonly logger = new Logger(BoardsService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly activity: ActivityService,
    private readonly liveblocks: LiveblocksService,
  ) {}

  private summary(board: BoardWithCreator, role: BoardRole): BoardSummary {
    return {
      id: board.id,
      workspaceId: board.workspaceId,
      name: board.name,
      description: board.description,
      visibility: board.visibility,
      role,
      nodeCount: board.nodeCount,
      createdBy: userSummary(board.createdBy),
      createdAt: board.createdAt.toISOString(),
      updatedAt: board.updatedAt.toISOString(),
    };
  }

  private shareUrl(token: string | null): string | null {
    return token ? `${this.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/share/${token}` : null;
  }

  /** Boards in a workspace the user may open, most recently updated first. */
  async list(userId: string, workspaceId: string): Promise<BoardSummary[]> {
    const { role: workspaceRole } = await this.access.requireWorkspace(userId, workspaceId, "workspace.view");
    const isAdmin = workspaceRoleAtLeast(workspaceRole, "ADMIN");
    const boards = await this.prisma.client.board.findMany({
      where: {
        workspaceId,
        ...(isAdmin
          ? {}
          : { OR: [{ visibility: "WORKSPACE" }, { createdById: userId }, { permissions: { some: { userId } } }] }),
      },
      orderBy: { updatedAt: "desc" },
      include: { createdBy: { select: userSelect }, permissions: { where: { userId }, select: { role: true } } },
    });
    const result: BoardSummary[] = [];
    for (const board of boards) {
      const role = resolveBoardRole({
        workspaceRole,
        visibility: board.visibility,
        isCreator: board.createdById === userId,
        explicitRole: board.permissions[0]?.role ?? null,
      });
      if (role) result.push(this.summary(board, role));
    }
    return result;
  }

  async create(user: UserProfile, workspaceId: string, input: CreateBoardInput): Promise<BoardSummary> {
    await this.access.requireWorkspace(user.id, workspaceId, "boards.create");
    const board = await this.prisma.client.$transaction(async (tx) => {
      const created = await tx.board.create({
        data: {
          workspaceId,
          name: input.name,
          description: input.description,
          visibility: input.visibility,
          document: toJson(EMPTY_DOCUMENT),
          createdById: user.id,
        },
        include: { createdBy: { select: userSelect } },
      });
      await this.activity.record(
        { workspaceId, actorId: user.id, boardId: created.id, type: "board.created", meta: { boardName: created.name } },
        tx,
      );
      return created;
    });
    return this.summary(board, "EDITOR");
  }

  async detail(user: UserProfile, boardId: string): Promise<BoardDetail> {
    const access = await this.access.requireBoard(user.id, boardId, "board.view");
    return this.toDetail(access);
  }

  private async toDetail(access: BoardAccess): Promise<BoardDetail> {
    const board = await this.prisma.client.board.findUniqueOrThrow({
      where: { id: access.board.id },
      include: { createdBy: { select: userSelect } },
    });
    const canManage = access.role === "EDITOR" && workspaceRoleAtLeast(access.workspaceRole, "EDITOR");
    return {
      ...this.summary(board, access.role),
      workspace: { id: access.workspace.id, name: access.workspace.name, role: access.workspaceRole },
      document: readDocument(board.document),
      documentRevision: board.documentRevision,
      shareEnabled: board.shareToken !== null,
      // Only people who can manage sharing see the link itself.
      shareUrl: canManage ? this.shareUrl(board.shareToken) : null,
      roomId: this.liveblocks.enabled ? this.liveblocks.roomId(board.id) : null,
      realtime: this.liveblocks.enabled,
    };
  }

  async update(user: UserProfile, boardId: string, input: UpdateBoardInput): Promise<BoardDetail> {
    const access = await this.access.requireBoard(user.id, boardId, "board.manage");
    await this.prisma.client.$transaction(async (tx) => {
      await tx.board.update({ where: { id: boardId }, data: input });
      if (input.name && input.name !== access.board.name) {
        await this.activity.record(
          {
            workspaceId: access.workspace.id,
            actorId: user.id,
            boardId,
            type: "board.renamed",
            meta: { from: access.board.name, boardName: input.name },
          },
          tx,
        );
      }
    });
    await this.liveblocks.broadcast(boardId, { type: "board.updated" });
    return this.toDetail({ ...access, board: { ...access.board, ...input } as Board });
  }

  async remove(user: UserProfile, boardId: string): Promise<void> {
    const access = await this.access.requireBoard(user.id, boardId, "board.manage");
    await this.prisma.client.$transaction(async (tx) => {
      await tx.board.delete({ where: { id: boardId } });
      await this.activity.record(
        { workspaceId: access.workspace.id, actorId: user.id, type: "board.deleted", meta: { boardName: access.board.name } },
        tx,
      );
    });
    await this.liveblocks.deleteRoom(boardId);
  }

  /** Durable checkpoint of the canvas. Live edits flow through Liveblocks; clients checkpoint here. */
  async saveDocument(user: UserProfile, boardId: string, document: BoardDocument): Promise<{ revision: number; savedAt: string }> {
    await this.access.requireBoard(user.id, boardId, "board.edit");
    const updated = await this.prisma.client.board.update({
      where: { id: boardId },
      data: { document: toJson(document), nodeCount: document.nodes.length, documentRevision: { increment: 1 } },
      select: { documentRevision: true, updatedAt: true },
    });
    return { revision: updated.documentRevision, savedAt: updated.updatedAt.toISOString() };
  }

  // ── Sharing & permissions ──

  async setSharing(user: UserProfile, boardId: string, enabled: boolean): Promise<{ shareEnabled: boolean; shareUrl: string | null }> {
    await this.access.requireBoard(user.id, boardId, "board.manage");
    // A fresh 192-bit token each time sharing is turned on, so old links stop working.
    const shareToken = enabled ? randomBytes(24).toString("base64url") : null;
    await this.prisma.client.board.update({ where: { id: boardId }, data: { shareToken } });
    return { shareEnabled: enabled, shareUrl: this.shareUrl(shareToken) };
  }

  async shared(token: string): Promise<SharedBoard> {
    const board = await this.prisma.client.board.findUnique({
      where: { shareToken: token },
      include: { workspace: { select: { name: true } } },
    });
    if (!board) throw errors.notFound("Shared board");
    return {
      name: board.name,
      description: board.description,
      workspaceName: board.workspace.name,
      document: readDocument(board.document),
      updatedAt: board.updatedAt.toISOString(),
    };
  }

  async permissions(user: UserProfile, boardId: string): Promise<BoardPermissionSummary[]> {
    await this.access.requireBoard(user.id, boardId, "board.view");
    const rows = await this.prisma.client.boardPermission.findMany({
      where: { boardId },
      include: { user: { select: userSelect } },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((p) => ({ userId: p.userId, role: p.role, user: userSummary(p.user) }));
  }

  async setPermission(user: UserProfile, boardId: string, targetUserId: string, role: BoardRole | null): Promise<BoardPermissionSummary[]> {
    const access = await this.access.requireBoard(user.id, boardId, "board.manage");
    const member = await this.access.workspaceRole(targetUserId, access.workspace.id);
    if (!member) throw errors.badRequest("Only workspace members can be given access to a board.");
    if (role === null) {
      await this.prisma.client.boardPermission.deleteMany({ where: { boardId, userId: targetUserId } });
    } else {
      await this.prisma.client.boardPermission.upsert({
        where: { boardId_userId: { boardId, userId: targetUserId } },
        create: { boardId, userId: targetUserId, role },
        update: { role },
      });
    }
    return this.permissions(user, boardId);
  }

  async liveblocksAuth(user: UserProfile, boardId: string): Promise<{ status: number; body: string }> {
    const access = await this.access.requireBoard(user.id, boardId, "board.view");
    if (!this.liveblocks.enabled) throw errors.badRequest("Realtime collaboration is not configured on this server.");
    return this.liveblocks.authorize(user, boardId, access.role, async () => {
      const board = await this.prisma.client.board.findUniqueOrThrow({ where: { id: boardId }, select: { document: true } });
      return readDocument(board.document);
    });
  }

  // ── Snapshots ──

  private snapshotSummary(s: {
    id: string;
    name: string;
    description: string;
    nodeCount: number;
    edgeCount: number;
    createdAt: Date;
    createdBy: { id: string; name: string; email: string; imageUrl: string | null };
  }): SnapshotSummary {
    return {
      id: s.id,
      name: s.name,
      description: s.description,
      nodeCount: s.nodeCount,
      edgeCount: s.edgeCount,
      createdBy: userSummary(s.createdBy),
      createdAt: s.createdAt.toISOString(),
    };
  }

  /** The current authoritative board state: live Liveblocks storage if available, otherwise the checkpoint. */
  private async currentDocument(board: Board): Promise<BoardDocument> {
    if (this.liveblocks.enabled) {
      try {
        const live = await this.liveblocks.readFlow(board.id);
        if (live) return live;
      } catch (error) {
        this.logger.warn(`Falling back to checkpoint for board ${board.id}: ${(error as Error).message}`);
      }
    }
    return readDocument(board.document);
  }

  async snapshots(user: UserProfile, boardId: string): Promise<SnapshotSummary[]> {
    await this.access.requireBoard(user.id, boardId, "board.view");
    const rows = await this.prisma.client.boardSnapshot.findMany({
      where: { boardId },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, description: true, nodeCount: true, edgeCount: true, createdAt: true, createdBy: { select: userSelect } },
    });
    return rows.map((s) => this.snapshotSummary(s));
  }

  async createSnapshot(user: UserProfile, boardId: string, input: CreateSnapshotInput): Promise<SnapshotSummary> {
    const access = await this.access.requireBoard(user.id, boardId, "board.snapshot");
    // In realtime mode the server reads the live room so the snapshot cannot be forged or stale.
    const live = this.liveblocks.enabled ? await this.currentDocument(access.board) : null;
    const document = live ?? input.document;
    const snapshot = await this.prisma.client.$transaction(async (tx) => {
      const created = await tx.boardSnapshot.create({
        data: {
          boardId,
          name: input.name,
          description: input.description,
          document: toJson(document),
          nodeCount: document.nodes.length,
          edgeCount: document.edges.length,
          createdById: user.id,
        },
        include: { createdBy: { select: userSelect } },
      });
      // Taking a snapshot is also a checkpoint.
      await tx.board.update({
        where: { id: boardId },
        data: { document: toJson(document), nodeCount: document.nodes.length, documentRevision: { increment: 1 } },
      });
      await this.activity.record(
        {
          workspaceId: access.workspace.id,
          actorId: user.id,
          boardId,
          type: "snapshot.created",
          meta: { snapshot: created.name, boardName: access.board.name },
        },
        tx,
      );
      return created;
    });
    await this.liveblocks.broadcast(boardId, { type: "snapshots.changed" });
    return this.snapshotSummary(snapshot);
  }

  async snapshot(user: UserProfile, boardId: string, snapshotId: string): Promise<SnapshotDetail> {
    const access = await this.access.requireBoard(user.id, boardId, "board.view");
    const row = await this.prisma.client.boardSnapshot.findFirst({
      where: { id: snapshotId, boardId },
      include: { createdBy: { select: userSelect } },
    });
    if (!row) throw errors.notFound("Snapshot");
    const document = readDocument(row.document);
    const current = await this.currentDocument(access.board);
    return { ...this.snapshotSummary(row), document, diffFromCurrent: diffDocuments(current, document) };
  }

  /**
   * Restores a snapshot. The current state is first saved as an automatic
   * snapshot so a restore can always be undone, then the live room (if any)
   * and the checkpoint are replaced.
   */
  async restoreSnapshot(user: UserProfile, boardId: string, snapshotId: string): Promise<BoardDetail> {
    const access = await this.access.requireBoard(user.id, boardId, "board.restore");
    const row = await this.prisma.client.boardSnapshot.findFirst({ where: { id: snapshotId, boardId } });
    if (!row) throw errors.notFound("Snapshot");
    const target = readDocument(row.document);
    const current = await this.currentDocument(access.board);

    await this.prisma.client.$transaction(async (tx) => {
      await tx.boardSnapshot.create({
        data: {
          boardId,
          name: `Before restoring “${row.name}”`,
          description: "Saved automatically before a restore.",
          document: toJson(current),
          nodeCount: current.nodes.length,
          edgeCount: current.edges.length,
          createdById: user.id,
        },
      });
      await tx.board.update({
        where: { id: boardId },
        data: { document: toJson(target), nodeCount: target.nodes.length, documentRevision: { increment: 1 } },
      });
      await this.activity.record(
        {
          workspaceId: access.workspace.id,
          actorId: user.id,
          boardId,
          type: "snapshot.restored",
          meta: { snapshot: row.name, boardName: access.board.name },
        },
        tx,
      );
    });

    if (this.liveblocks.enabled) {
      await this.liveblocks.replaceFlow(boardId, target);
      await this.liveblocks.broadcast(boardId, { type: "board.restored", snapshotName: row.name, by: user.name });
    }
    return this.toDetail(access);
  }
}
