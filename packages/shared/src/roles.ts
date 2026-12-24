/**
 * Roles and permission rules. This module is the single source of truth for
 * authorization decisions; the API enforces it, the web app only uses it to
 * decide what to render.
 */

export const WORKSPACE_ROLES = ["OWNER", "ADMIN", "EDITOR", "VIEWER"] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export const BOARD_ROLES = ["EDITOR", "VIEWER"] as const;
export type BoardRole = (typeof BOARD_ROLES)[number];

export const BOARD_VISIBILITIES = ["WORKSPACE", "PRIVATE"] as const;
export type BoardVisibility = (typeof BOARD_VISIBILITIES)[number];

export const WORKSPACE_TYPES = ["PERSONAL", "TEAM", "AGENCY", "EDUCATION"] as const;
export type WorkspaceType = (typeof WORKSPACE_TYPES)[number];

const WORKSPACE_RANK: Record<WorkspaceRole, number> = {
  VIEWER: 0,
  EDITOR: 1,
  ADMIN: 2,
  OWNER: 3,
};

export function workspaceRoleAtLeast(role: WorkspaceRole | null | undefined, minimum: WorkspaceRole): boolean {
  if (!role) return false;
  return WORKSPACE_RANK[role] >= WORKSPACE_RANK[minimum];
}

export type WorkspaceAction =
  | "workspace.view"
  | "workspace.rename"
  | "workspace.delete"
  | "members.view"
  | "members.invite"
  | "members.changeRole"
  | "members.remove"
  | "boards.create";

const WORKSPACE_ACTION_MIN: Record<WorkspaceAction, WorkspaceRole> = {
  "workspace.view": "VIEWER",
  "workspace.rename": "ADMIN",
  "workspace.delete": "OWNER",
  "members.view": "VIEWER",
  "members.invite": "ADMIN",
  "members.changeRole": "ADMIN",
  "members.remove": "ADMIN",
  "boards.create": "EDITOR",
};

export function canWorkspace(role: WorkspaceRole | null | undefined, action: WorkspaceAction): boolean {
  return workspaceRoleAtLeast(role, WORKSPACE_ACTION_MIN[action]);
}

/**
 * Whether `actor` may assign `nextRole` to a member who currently has `targetRole`.
 * - Only owners may grant or revoke OWNER.
 * - Admins may manage EDITOR/VIEWER/ADMIN members but not owners.
 */
export function canAssignRole(actor: WorkspaceRole, targetRole: WorkspaceRole, nextRole: WorkspaceRole): boolean {
  if (!canWorkspace(actor, "members.changeRole")) return false;
  if (actor === "OWNER") return true;
  // actor is ADMIN
  return targetRole !== "OWNER" && nextRole !== "OWNER";
}

export function canRemoveMember(actor: WorkspaceRole, targetRole: WorkspaceRole, isSelf: boolean): boolean {
  if (isSelf) return actor !== "OWNER"; // owners must transfer ownership first; anyone else may leave
  if (!canWorkspace(actor, "members.remove")) return false;
  if (actor === "OWNER") return true;
  return targetRole !== "OWNER";
}

export interface BoardAccessInput {
  workspaceRole: WorkspaceRole | null;
  visibility: BoardVisibility;
  isCreator: boolean;
  explicitRole: BoardRole | null;
}

/**
 * Resolves the effective role a user has on a board, or null for no access.
 *
 * - Non-members of the workspace never have access (sharing links are a
 *   separate, read-only channel that does not use this function).
 * - Workspace owners/admins always edit.
 * - WORKSPACE boards: an explicit board permission overrides the workspace role
 *   (used to restrict an editor to viewer on one board, or promote a viewer).
 * - PRIVATE boards: only the creator and explicitly permitted members.
 */
export function resolveBoardRole(input: BoardAccessInput): BoardRole | null {
  const { workspaceRole, visibility, isCreator, explicitRole } = input;
  if (!workspaceRole) return null;
  if (workspaceRoleAtLeast(workspaceRole, "ADMIN")) return "EDITOR";
  if (isCreator && workspaceRole !== "VIEWER") return "EDITOR";
  if (explicitRole) return explicitRole;
  if (visibility === "PRIVATE") return isCreator ? "VIEWER" : null;
  return workspaceRole === "EDITOR" ? "EDITOR" : "VIEWER";
}

export type BoardAction =
  | "board.view"
  | "board.edit"
  | "board.comment"
  | "board.snapshot"
  | "board.restore"
  | "board.manage";

export function canBoard(
  boardRole: BoardRole | null,
  action: BoardAction,
  workspaceRole: WorkspaceRole | null = null,
): boolean {
  if (!boardRole) return false;
  switch (action) {
    case "board.view":
    case "board.comment":
      return true;
    case "board.edit":
    case "board.snapshot":
    case "board.restore":
      return boardRole === "EDITOR";
    case "board.manage":
      // rename, visibility, sharing, delete, permissions
      return boardRole === "EDITOR" && workspaceRoleAtLeast(workspaceRole, "EDITOR");
  }
}
