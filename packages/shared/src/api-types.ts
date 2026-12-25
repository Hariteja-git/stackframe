import type { BoardRole, BoardVisibility, WorkspaceRole, WorkspaceType } from "./roles.js";
import type { BoardDocument, DocumentDiff } from "./canvas.js";
import type { DecisionStatus } from "./schemas.js";

/** Response shapes returned by the REST API. Dates are ISO strings. */

export interface ApiError {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  imageUrl: string | null;
}

export interface MeResponse {
  user: UserSummary;
  workspaces: WorkspaceSummary[];
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  type: WorkspaceType;
  role: WorkspaceRole;
  memberCount: number;
  /** Members with an app tab open right now (heartbeat within the presence window). */
  onlineCount: number;
  boardCount: number;
  createdAt: string;
}

export interface MemberSummary {
  userId: string;
  role: WorkspaceRole;
  joinedAt: string;
  user: UserSummary;
  online: boolean;
  /** Last heartbeat, or null if they have not opened the app since presence was added. */
  lastActiveAt: string | null;
}

export interface InvitationSummary {
  id: string;
  email: string;
  role: WorkspaceRole;
  createdAt: string;
  expiresAt: string;
  invitedBy: UserSummary;
}

export interface CreatedInvitation extends InvitationSummary {
  /** Present only in the response that creates the invitation. */
  url: string;
}

export interface InvitationPreview {
  workspaceName: string;
  role: WorkspaceRole;
  email: string;
  invitedBy: string;
  expired: boolean;
  accepted: boolean;
}

/** A workspace's join link, as admins see it. `url` is null while the link is off. */
export interface JoinLink {
  url: string | null;
}

/** What anyone holding a join link may learn before signing in. */
export interface JoinLinkPreview {
  workspaceName: string;
}

export type JoinRequestStatus = "PENDING" | "ADMITTED" | "DENIED";

/** The requester's own view of their place in the waiting room. */
export interface MyJoinRequest {
  id: string;
  status: JoinRequestStatus | "MEMBER";
  workspaceName: string;
  /** Set once they're in: where to send them. */
  workspaceId: string | null;
  boardId: string | null;
}

/** A person waiting to be let in, as admins see them. */
export interface PendingJoinRequest {
  id: string;
  user: UserSummary;
  boardName: string | null;
  createdAt: string;
}

export interface BoardSummary {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  visibility: BoardVisibility;
  role: BoardRole;
  nodeCount: number;
  createdBy: UserSummary;
  createdAt: string;
  updatedAt: string;
}

export interface BoardDetail extends BoardSummary {
  workspace: { id: string; name: string; role: WorkspaceRole };
  document: BoardDocument;
  documentRevision: number;
  shareEnabled: boolean;
  shareUrl: string | null;
  /** Liveblocks room id; present only when realtime collaboration is configured. */
  roomId: string | null;
  realtime: boolean;
}

export interface BoardPermissionSummary {
  userId: string;
  role: BoardRole;
  user: UserSummary;
}

export interface SharedBoard {
  name: string;
  description: string;
  workspaceName: string;
  document: BoardDocument;
  updatedAt: string;
}

export interface SnapshotSummary {
  id: string;
  name: string;
  description: string;
  nodeCount: number;
  edgeCount: number;
  createdBy: UserSummary;
  createdAt: string;
}

export interface SnapshotDetail extends SnapshotSummary {
  document: BoardDocument;
  diffFromCurrent: DocumentDiff;
}

export interface CommentReplySummary {
  id: string;
  body: string;
  author: UserSummary;
  createdAt: string;
}

export interface CommentSummary {
  id: string;
  boardId: string;
  nodeId: string | null;
  body: string;
  resolved: boolean;
  resolvedAt: string | null;
  author: UserSummary;
  replies: CommentReplySummary[];
  createdAt: string;
}

export interface DecisionSummary {
  id: string;
  boardId: string;
  title: string;
  question: string;
  context: string;
  alternatives: string[];
  decision: string;
  reasoning: string;
  status: DecisionStatus;
  linkedNodeIds: string[];
  contributors: UserSummary[];
  createdBy: UserSummary;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ActivityType =
  | "workspace.created"
  | "member.joined"
  | "member.removed"
  | "member.role_changed"
  | "board.created"
  | "board.renamed"
  | "board.deleted"
  | "snapshot.created"
  | "snapshot.restored"
  | "comment.created"
  | "decision.created"
  | "decision.updated";

export interface ActivitySummary {
  id: string;
  type: ActivityType;
  actor: UserSummary;
  boardId: string | null;
  boardName: string | null;
  meta: Record<string, unknown>;
  createdAt: string;
}

export type NotificationType =
  | "mention"
  | "comment_reply"
  | "invitation_accepted"
  | "snapshot_restored"
  | "join_requested"
  | "join_admitted";

export interface NotificationSummary {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  href: string | null;
  read: boolean;
  createdAt: string;
}

export interface LiveblocksAuthResponse {
  token: string;
}
