import { Injectable } from "@nestjs/common";
import type { Board, Workspace } from "@stackframe/database";
import {
  canBoard,
  canWorkspace,
  resolveBoardRole,
  type BoardAction,
  type BoardRole,
  type WorkspaceAction,
  type WorkspaceRole,
} from "@stackframe/shared";
import { errors } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";

export interface WorkspaceAccess {
  workspace: Workspace;
  role: WorkspaceRole;
}

export interface BoardAccess {
  board: Board;
  workspace: Workspace;
  workspaceRole: WorkspaceRole;
  role: BoardRole;
}

/**
 * Central authorization. Every controller resolves access through here, so IDs
 * from the request are always treated as untrusted. A caller without access
 * gets 404 (not 403) so private resource IDs cannot be probed.
 */
@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  async workspaceRole(userId: string, workspaceId: string): Promise<WorkspaceRole | null> {
    const member = await this.prisma.client.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: { role: true },
    });
    return member?.role ?? null;
  }

  async requireWorkspace(userId: string, workspaceId: string, action: WorkspaceAction): Promise<WorkspaceAccess> {
    const membership = await this.prisma.client.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      include: { workspace: true },
    });
    if (!membership) throw errors.notFound("Workspace");
    if (!canWorkspace(membership.role, action)) throw errors.forbidden();
    return { workspace: membership.workspace, role: membership.role };
  }

  async boardAccess(userId: string, boardId: string): Promise<BoardAccess | null> {
    const board = await this.prisma.client.board.findUnique({
      where: { id: boardId },
      include: {
        workspace: { include: { members: { where: { userId }, select: { role: true } } } },
        permissions: { where: { userId }, select: { role: true } },
      },
    });
    if (!board) return null;
    const workspaceRole = board.workspace.members[0]?.role ?? null;
    const role = resolveBoardRole({
      workspaceRole,
      visibility: board.visibility,
      isCreator: board.createdById === userId,
      explicitRole: board.permissions[0]?.role ?? null,
    });
    if (!role || !workspaceRole) return null;
    const { members: _m, ...workspace } = board.workspace;
    const { permissions: _p, workspace: _w, ...plainBoard } = board;
    return { board: plainBoard, workspace, workspaceRole, role };
  }

  async requireBoard(userId: string, boardId: string, action: BoardAction): Promise<BoardAccess> {
    const access = await this.boardAccess(userId, boardId);
    if (!access) throw errors.notFound("Board");
    if (!canBoard(access.role, action, access.workspaceRole)) {
      throw errors.forbidden(
        action === "board.edit" || action === "board.restore" || action === "board.snapshot"
          ? "You have view access to this board. Ask an editor for edit access."
          : undefined,
      );
    }
    return access;
  }
}
