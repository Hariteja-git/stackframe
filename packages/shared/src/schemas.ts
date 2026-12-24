import { z } from "zod";
import { BOARD_ROLES, BOARD_VISIBILITIES, WORKSPACE_ROLES, WORKSPACE_TYPES } from "./roles.js";
import { boardDocumentSchema } from "./canvas.js";

/** Request validation schemas shared by the web app (forms) and the API (pipes). */

const name = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "Required")
    .max(max, `Keep it under ${max} characters`);

export const idSchema = z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/, "Invalid id");

export const createWorkspaceSchema = z.object({
  name: name(60),
  type: z.enum(WORKSPACE_TYPES),
});
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;

export const updateWorkspaceSchema = z.object({
  name: name(60),
});
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;

export const deleteWorkspaceSchema = z.object({
  /** The user must type the workspace name to confirm deletion. */
  confirmName: z.string().trim().min(1),
});

export const createInvitationSchema = z.object({
  email: z.email("Enter a valid email address").trim().toLowerCase().max(254),
  role: z.enum(WORKSPACE_ROLES).exclude(["OWNER"]),
});
export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;

/** Turning a workspace's join link on (a new link each time) or off. */
export const joinLinkSettingsSchema = z.object({
  enabled: z.boolean(),
});

/** Asking to join through a join link, optionally from a link that points at a board. */
export const joinRequestSchema = z.object({
  boardId: idSchema.optional(),
});

/** Letting someone in from the waiting room. Owners are only ever made by an owner, later. */
export const admitJoinRequestSchema = z.object({
  role: z.enum(WORKSPACE_ROLES).exclude(["OWNER"]),
});
export type AdmitJoinRequestInput = z.infer<typeof admitJoinRequestSchema>;

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(20).max(200),
});

export const updateMemberSchema = z.object({
  role: z.enum(WORKSPACE_ROLES),
});

export const createBoardSchema = z.object({
  name: name(80),
  description: z.string().trim().max(500).default(""),
  visibility: z.enum(BOARD_VISIBILITIES).default("WORKSPACE"),
});
export type CreateBoardInput = z.infer<typeof createBoardSchema>;

export const updateBoardSchema = z
  .object({
    name: name(80).optional(),
    description: z.string().trim().max(500).optional(),
    visibility: z.enum(BOARD_VISIBILITIES).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");
export type UpdateBoardInput = z.infer<typeof updateBoardSchema>;

export const boardPermissionSchema = z.object({
  userId: idSchema,
  role: z.enum(BOARD_ROLES).nullable(),
});

export const shareSettingsSchema = z.object({
  enabled: z.boolean(),
});

export const saveDocumentSchema = z.object({
  document: boardDocumentSchema,
});

export const createSnapshotSchema = z.object({
  name: name(80),
  description: z.string().trim().max(500).default(""),
  document: boardDocumentSchema,
});
export type CreateSnapshotInput = z.infer<typeof createSnapshotSchema>;

export const createCommentSchema = z.object({
  body: z.string().trim().min(1, "Write something first").max(4000),
  nodeId: z.string().max(64).nullish(),
});
export type CreateCommentInput = z.infer<typeof createCommentSchema>;

export const createReplySchema = z.object({
  body: z.string().trim().min(1, "Write something first").max(4000),
});

export const resolveCommentSchema = z.object({
  resolved: z.boolean(),
});

export const DECISION_STATUSES = ["PROPOSED", "ACCEPTED", "SUPERSEDED", "REJECTED"] as const;
export type DecisionStatus = (typeof DECISION_STATUSES)[number];

const decisionFields = {
  title: name(140),
  question: z.string().trim().max(2000),
  context: z.string().trim().max(10_000),
  alternatives: z.array(z.string().trim().min(1).max(500)).max(20),
  decision: z.string().trim().max(10_000),
  reasoning: z.string().trim().max(10_000),
  status: z.enum(DECISION_STATUSES),
  linkedNodeIds: z.array(z.string().max(64)).max(50),
};

export const decisionInputSchema = z.object({
  ...decisionFields,
  question: decisionFields.question.default(""),
  context: decisionFields.context.default(""),
  alternatives: decisionFields.alternatives.default([]),
  decision: decisionFields.decision.default(""),
  reasoning: decisionFields.reasoning.default(""),
  status: decisionFields.status.default("PROPOSED"),
  linkedNodeIds: decisionFields.linkedNodeIds.default([]),
});
export type DecisionInput = z.infer<typeof decisionInputSchema>;

/** Partial update: no defaults, so omitted fields stay untouched. */
export const updateDecisionSchema = z
  .object(decisionFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");
export type UpdateDecisionInput = z.infer<typeof updateDecisionSchema>;

export const mentionPattern = /@\[([^\]\n]{1,80})\]\(([A-Za-z0-9_-]{1,64})\)/g;

/** Extracts unique user ids from `@[Name](userId)` mention tokens. */
export function extractMentions(body: string): string[] {
  const ids = new Set<string>();
  for (const match of body.matchAll(mentionPattern)) {
    if (match[2]) ids.add(match[2]);
  }
  return [...ids];
}
