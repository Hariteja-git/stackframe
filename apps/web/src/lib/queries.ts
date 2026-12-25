"use client";

import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useCallback } from "react";
import type {
  ActivitySummary,
  BoardDetail,
  BoardDocument,
  BoardPermissionSummary,
  BoardRole,
  BoardSummary,
  CommentSummary,
  CreateBoardInput,
  CreatedInvitation,
  CreateInvitationInput,
  CreateWorkspaceInput,
  DecisionInput,
  DecisionSummary,
  InvitationPreview,
  InvitationSummary,
  JoinLink,
  JoinLinkPreview,
  MyJoinRequest,
  PendingJoinRequest,
  MemberSummary,
  MeResponse,
  NotificationSummary,
  SharedBoard,
  SnapshotDetail,
  SnapshotSummary,
  UpdateBoardInput,
  UpdateDecisionInput,
  WorkspaceRole,
  WorkspaceSummary,
} from "@stackframe/shared";
import { apiRequest, type RequestOptions } from "./api";
import { useSession } from "./auth/session-context";

export const keys = {
  me: ["me"] as const,
  workspace: (id: string) => ["workspace", id] as const,
  boards: (workspaceId: string) => ["boards", workspaceId] as const,
  members: (workspaceId: string) => ["members", workspaceId] as const,
  invitations: (workspaceId: string) => ["invitations", workspaceId] as const,
  joinLink: (workspaceId: string) => ["join-link", workspaceId] as const,
  joinRequests: (workspaceId: string) => ["join-requests", workspaceId] as const,
  activity: (workspaceId: string) => ["activity", workspaceId] as const,
  notifications: ["notifications"] as const,
  board: (id: string) => ["board", id] as const,
  permissions: (boardId: string) => ["permissions", boardId] as const,
  snapshots: (boardId: string) => ["snapshots", boardId] as const,
  snapshot: (boardId: string, id: string) => ["snapshot", boardId, id] as const,
  comments: (boardId: string) => ["comments", boardId] as const,
  decisions: (boardId: string) => ["decisions", boardId] as const,
};

export function useApi() {
  const { getToken } = useSession();
  return useCallback(<T,>(path: string, options?: RequestOptions) => apiRequest<T>(getToken, path, options), [getToken]);
}

function useInvalidate() {
  const client = useQueryClient();
  return useCallback((...keyList: QueryKey[]) => Promise.all(keyList.map((k) => client.invalidateQueries({ queryKey: k }))), [client]);
}

// ── Account & workspaces ────────────────────────────────────────────────────

export function useMe() {
  const api = useApi();
  // Refreshed every half minute so member and online counts stay current.
  return useQuery({ queryKey: keys.me, queryFn: () => api<MeResponse>("/me"), refetchInterval: 30_000 });
}

export function useWorkspace(id: string) {
  const api = useApi();
  return useQuery({ queryKey: keys.workspace(id), queryFn: () => api<WorkspaceSummary>(`/workspaces/${id}`) });
}

export function useCreateWorkspace() {
  const api = useApi();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: CreateWorkspaceInput) => api<WorkspaceSummary>("/workspaces", { method: "POST", body: input }),
    onSuccess: () => invalidate(keys.me),
  });
}

export function useRenameWorkspace(id: string) {
  const api = useApi();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (name: string) => api<WorkspaceSummary>(`/workspaces/${id}`, { method: "PATCH", body: { name } }),
    onSuccess: () => invalidate(keys.me, keys.workspace(id)),
  });
}

export function useDeleteWorkspace(id: string) {
  const api = useApi();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (confirmName: string) => api<void>(`/workspaces/${id}`, { method: "DELETE", body: { confirmName } }),
    onSuccess: () => invalidate(keys.me),
  });
}

export function useActivity(workspaceId: string) {
  const api = useApi();
  return useQuery({
    queryKey: keys.activity(workspaceId),
    queryFn: () => api<ActivitySummary[]>(`/workspaces/${workspaceId}/activity`),
  });
}

// ── Members & invitations ───────────────────────────────────────────────────

export function useMembers(workspaceId: string) {
  const api = useApi();
  return useQuery({
    queryKey: keys.members(workspaceId),
    queryFn: () => api<MemberSummary[]>(`/workspaces/${workspaceId}/members`),
    refetchInterval: 20_000,
  });
}

export function useChangeRole(workspaceId: string) {
  const api = useApi();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: WorkspaceRole }) =>
      api<MemberSummary[]>(`/workspaces/${workspaceId}/members/${userId}`, { method: "PATCH", body: { role } }),
    onSuccess: () => invalidate(keys.members(workspaceId), keys.me, keys.activity(workspaceId)),
  });
}

export function useRemoveMember(workspaceId: string) {
  const api = useApi();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (userId: string) => api<void>(`/workspaces/${workspaceId}/members/${userId}`, { method: "DELETE" }),
    onSuccess: () => invalidate(keys.members(workspaceId), keys.me, keys.activity(workspaceId)),
  });
}

export function useInvitations(workspaceId: string, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: keys.invitations(workspaceId),
    queryFn: () => api<InvitationSummary[]>(`/workspaces/${workspaceId}/invitations`),
    enabled,
  });
}

export function useInvite(workspaceId: string) {
  const api = useApi();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: CreateInvitationInput) =>
      api<CreatedInvitation>(`/workspaces/${workspaceId}/invitations`, { method: "POST", body: input }),
    onSuccess: () => invalidate(keys.invitations(workspaceId)),
  });
}

export function useRevokeInvitation(workspaceId: string) {
  const api = useApi();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/workspaces/${workspaceId}/invitations/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidate(keys.invitations(workspaceId)),
  });
}

export function useInvitationPreview(token: string) {
  const api = useApi();
  return useQuery({
    queryKey: ["invitation", token],
    queryFn: () => api<InvitationPreview>(`/invitations/${token}`, { anonymous: true }),
    retry: false,
  });
}

export function useAcceptInvitation() {
  const api = useApi();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (token: string) => api<{ workspaceId: string }>("/invitations/accept", { method: "POST", body: { token } }),
    onSuccess: () => invalidate(keys.me),
  });
}

// ── Join links and the waiting room ─────────────────────────────────────────

export function useJoinLink(workspaceId: string, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: keys.joinLink(workspaceId),
    queryFn: () => api<JoinLink>(`/workspaces/${workspaceId}/join-link`),
    enabled,
  });
}

export function useSetJoinLink(workspaceId: string) {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) => api<JoinLink>(`/workspaces/${workspaceId}/join-link`, { method: "PUT", body: { enabled } }),
    onSuccess: (link) => client.setQueryData(keys.joinLink(workspaceId), link),
  });
}

/** People in the waiting room. Admins poll it so new arrivals show up without a reload. */
export function useJoinRequests(workspaceId: string, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: keys.joinRequests(workspaceId),
    queryFn: () => api<PendingJoinRequest[]>(`/workspaces/${workspaceId}/join-requests`),
    enabled,
    refetchInterval: 5_000,
  });
}

export function useAnswerJoinRequest(workspaceId: string) {
  const api = useApi();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: { id: string; admit: true; role: Exclude<WorkspaceRole, "OWNER"> } | { id: string; admit: false }) =>
      input.admit
        ? api<void>(`/workspaces/${workspaceId}/join-requests/${input.id}/admit`, { method: "POST", body: { role: input.role } })
        : api<void>(`/workspaces/${workspaceId}/join-requests/${input.id}/deny`, { method: "POST" }),
    onSettled: () => invalidate(keys.joinRequests(workspaceId), keys.members(workspaceId), keys.activity(workspaceId)),
  });
}

export function useJoinLinkPreview(token: string) {
  const api = useApi();
  return useQuery({
    queryKey: ["join-preview", token],
    queryFn: () => api<JoinLinkPreview>(`/join/${token}`, { anonymous: true }),
    retry: false,
  });
}

export function useRequestToJoin(token: string) {
  const api = useApi();
  return useMutation({
    mutationFn: (boardId: string | undefined) => api<MyJoinRequest>(`/join/${token}`, { method: "POST", body: boardId ? { boardId } : {} }),
  });
}

/** The waiting room checks every few seconds whether someone has let you in. */
export function useMyJoinRequest(requestId: string | null) {
  const api = useApi();
  return useQuery({
    queryKey: ["my-join-request", requestId],
    queryFn: () => api<MyJoinRequest>(`/join-requests/${requestId}`),
    enabled: Boolean(requestId),
    refetchInterval: (query) => (query.state.data?.status === "PENDING" ? 3_000 : false),
  });
}

// ── Notifications ───────────────────────────────────────────────────────────

export function useNotifications() {
  const api = useApi();
  return useQuery({
    queryKey: keys.notifications,
    queryFn: () => api<{ items: NotificationSummary[]; unread: number }>("/notifications"),
    refetchInterval: 60_000,
  });
}

export function useMarkNotificationsRead() {
  const api = useApi();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (ids: string[] | "all") => api<void>("/notifications/read", { method: "POST", body: { ids } }),
    onSuccess: () => invalidate(keys.notifications),
  });
}

// ── Boards ──────────────────────────────────────────────────────────────────

export function useBoards(workspaceId: string) {
  const api = useApi();
  return useQuery({
    queryKey: keys.boards(workspaceId),
    queryFn: () => api<BoardSummary[]>(`/workspaces/${workspaceId}/boards`),
  });
}

export function useCreateBoard(workspaceId: string) {
  const api = useApi();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: CreateBoardInput) =>
      api<BoardSummary>(`/workspaces/${workspaceId}/boards`, { method: "POST", body: input }),
    onSuccess: () => invalidate(keys.boards(workspaceId), keys.activity(workspaceId), keys.me),
  });
}

export function useBoard(id: string) {
  const api = useApi();
  return useQuery({
    queryKey: keys.board(id),
    queryFn: () => api<BoardDetail>(`/boards/${id}`),
    // The canvas owns live state; avoid refetching the document under the user.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: (count, error) => (error as { status?: number }).status !== 404 && count < 2,
  });
}

export function useUpdateBoard(board: Pick<BoardDetail, "id" | "workspaceId">) {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateBoardInput) => api<BoardDetail>(`/boards/${board.id}`, { method: "PATCH", body: input }),
    onSuccess: (detail) => {
      client.setQueryData<BoardDetail>(keys.board(board.id), (prev) => (prev ? { ...prev, ...detail, document: prev.document } : detail));
      void client.invalidateQueries({ queryKey: keys.boards(board.workspaceId) });
    },
  });
}

export function useDeleteBoard(workspaceId: string) {
  const api = useApi();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/boards/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidate(keys.boards(workspaceId), keys.activity(workspaceId), keys.me),
  });
}

export function useSaveDocument(boardId: string) {
  const api = useApi();
  return useCallback(
    (document: BoardDocument) =>
      api<{ revision: number; savedAt: string }>(`/boards/${boardId}/document`, { method: "PUT", body: { document } }),
    [api, boardId],
  );
}

export function useShareBoard(boardId: string) {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) =>
      api<{ shareEnabled: boolean; shareUrl: string | null }>(`/boards/${boardId}/share`, { method: "PUT", body: { enabled } }),
    onSuccess: (result) =>
      client.setQueryData<BoardDetail>(keys.board(boardId), (prev) => (prev ? { ...prev, ...result } : prev)),
  });
}

export function useBoardPermissions(boardId: string, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: keys.permissions(boardId),
    queryFn: () => api<BoardPermissionSummary[]>(`/boards/${boardId}/permissions`),
    enabled,
  });
}

export function useSetBoardPermission(boardId: string) {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { userId: string; role: BoardRole | null }) =>
      api<BoardPermissionSummary[]>(`/boards/${boardId}/permissions`, { method: "PUT", body: input }),
    onSuccess: (rows) => client.setQueryData(keys.permissions(boardId), rows),
  });
}

export function useSharedBoard(token: string) {
  const api = useApi();
  return useQuery({
    queryKey: ["shared", token],
    queryFn: () => api<SharedBoard>(`/share/${token}`, { anonymous: true }),
    retry: false,
  });
}

// ── Snapshots ───────────────────────────────────────────────────────────────

export function useSnapshots(boardId: string) {
  const api = useApi();
  return useQuery({
    queryKey: keys.snapshots(boardId),
    queryFn: () => api<SnapshotSummary[]>(`/boards/${boardId}/snapshots`),
  });
}

export function useSnapshot(boardId: string, snapshotId: string | null) {
  const api = useApi();
  return useQuery({
    queryKey: keys.snapshot(boardId, snapshotId ?? "none"),
    queryFn: () => api<SnapshotDetail>(`/boards/${boardId}/snapshots/${snapshotId}`),
    enabled: Boolean(snapshotId),
    staleTime: 0,
  });
}

export function useCreateSnapshot(boardId: string) {
  const api = useApi();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: { name: string; description?: string; document: BoardDocument }) =>
      api<SnapshotSummary>(`/boards/${boardId}/snapshots`, { method: "POST", body: input }),
    onSuccess: () => invalidate(keys.snapshots(boardId)),
  });
}

export function useRestoreSnapshot(boardId: string) {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (snapshotId: string) =>
      api<BoardDetail>(`/boards/${boardId}/snapshots/${snapshotId}/restore`, { method: "POST" }),
    onSuccess: (detail) => {
      client.setQueryData(keys.board(boardId), detail);
      void client.invalidateQueries({ queryKey: keys.snapshots(boardId) });
    },
  });
}

// ── Comments ────────────────────────────────────────────────────────────────

export function useComments(boardId: string) {
  const api = useApi();
  return useQuery({
    queryKey: keys.comments(boardId),
    queryFn: () => api<CommentSummary[]>(`/boards/${boardId}/comments`),
  });
}

export function useCommentMutations(boardId: string) {
  const api = useApi();
  const invalidate = useInvalidate();
  const done = () => invalidate(keys.comments(boardId));
  const create = useMutation({
    mutationFn: (input: { body: string; nodeId?: string | null }) =>
      api<CommentSummary>(`/boards/${boardId}/comments`, { method: "POST", body: input }),
    onSuccess: done,
  });
  const reply = useMutation({
    mutationFn: ({ commentId, body }: { commentId: string; body: string }) =>
      api<CommentSummary>(`/comments/${commentId}/replies`, { method: "POST", body: { body } }),
    onSuccess: done,
  });
  const resolve = useMutation({
    mutationFn: ({ commentId, resolved }: { commentId: string; resolved: boolean }) =>
      api<CommentSummary>(`/comments/${commentId}`, { method: "PATCH", body: { resolved } }),
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: (commentId: string) => api<void>(`/comments/${commentId}`, { method: "DELETE" }),
    onSuccess: done,
  });
  return { create, reply, resolve, remove };
}

// ── Decisions ───────────────────────────────────────────────────────────────

export function useDecisions(boardId: string) {
  const api = useApi();
  return useQuery({
    queryKey: keys.decisions(boardId),
    queryFn: () => api<DecisionSummary[]>(`/boards/${boardId}/decisions`),
  });
}

export function useDecisionMutations(boardId: string) {
  const api = useApi();
  const invalidate = useInvalidate();
  const done = () => invalidate(keys.decisions(boardId));
  const create = useMutation({
    mutationFn: (input: Partial<DecisionInput> & { title: string }) =>
      api<DecisionSummary>(`/boards/${boardId}/decisions`, { method: "POST", body: input }),
    onSuccess: done,
  });
  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateDecisionInput }) =>
      api<DecisionSummary>(`/decisions/${id}`, { method: "PATCH", body: input }),
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api<void>(`/decisions/${id}`, { method: "DELETE" }),
    onSuccess: done,
  });
  return { create, update, remove };
}
