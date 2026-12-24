import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Res } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Response } from "express";
import type { UserProfile } from "@stackframe/database";
import {
  boardPermissionSchema,
  createBoardSchema,
  createCommentSchema,
  createReplySchema,
  createSnapshotSchema,
  decisionInputSchema,
  idSchema,
  resolveCommentSchema,
  saveDocumentSchema,
  shareSettingsSchema,
  updateBoardSchema,
  updateDecisionSchema,
} from "@stackframe/shared";
import { z } from "zod";
import { CurrentUser, Public } from "../auth/auth.guard.js";
import { zod } from "../common/zod.pipe.js";
import { BoardsService } from "./boards.service.js";
import { CommentsService } from "../comments/comments.service.js";
import { DecisionsService } from "../decisions/decisions.service.js";

const shareToken = z.string().min(20).max(100);

@Controller()
export class BoardsController {
  constructor(
    private readonly boards: BoardsService,
    private readonly comments: CommentsService,
    private readonly decisions: DecisionsService,
  ) {}

  @Get("workspaces/:workspaceId/boards")
  list(@CurrentUser() user: UserProfile, @Param("workspaceId", zod(idSchema)) workspaceId: string) {
    return this.boards.list(user.id, workspaceId);
  }

  @Post("workspaces/:workspaceId/boards")
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  create(
    @CurrentUser() user: UserProfile,
    @Param("workspaceId", zod(idSchema)) workspaceId: string,
    @Body(zod(createBoardSchema)) body: z.infer<typeof createBoardSchema>,
  ) {
    return this.boards.create(user, workspaceId, body);
  }

  @Get("boards/:boardId")
  detail(@CurrentUser() user: UserProfile, @Param("boardId", zod(idSchema)) boardId: string) {
    return this.boards.detail(user, boardId);
  }

  @Patch("boards/:boardId")
  update(
    @CurrentUser() user: UserProfile,
    @Param("boardId", zod(idSchema)) boardId: string,
    @Body(zod(updateBoardSchema)) body: z.infer<typeof updateBoardSchema>,
  ) {
    return this.boards.update(user, boardId, body);
  }

  @Delete("boards/:boardId")
  @HttpCode(204)
  async remove(@CurrentUser() user: UserProfile, @Param("boardId", zod(idSchema)) boardId: string) {
    await this.boards.remove(user, boardId);
  }

  @Put("boards/:boardId/document")
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  saveDocument(
    @CurrentUser() user: UserProfile,
    @Param("boardId", zod(idSchema)) boardId: string,
    @Body(zod(saveDocumentSchema)) body: z.infer<typeof saveDocumentSchema>,
  ) {
    return this.boards.saveDocument(user, boardId, body.document);
  }

  /** Liveblocks auth endpoint: issues a room token scoped to the caller's board role. */
  @Post("boards/:boardId/liveblocks-auth")
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async liveblocksAuth(
    @CurrentUser() user: UserProfile,
    @Param("boardId", zod(idSchema)) boardId: string,
    @Res() res: Response,
  ) {
    const { status, body } = await this.boards.liveblocksAuth(user, boardId);
    res.status(status).type("application/json").send(body);
  }

  // ── Sharing & permissions ──

  @Put("boards/:boardId/share")
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  share(
    @CurrentUser() user: UserProfile,
    @Param("boardId", zod(idSchema)) boardId: string,
    @Body(zod(shareSettingsSchema)) body: z.infer<typeof shareSettingsSchema>,
  ) {
    return this.boards.setSharing(user, boardId, body.enabled);
  }

  @Public()
  @Get("share/:token")
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  shared(@Param("token", zod(shareToken)) token: string) {
    return this.boards.shared(token);
  }

  @Get("boards/:boardId/permissions")
  permissions(@CurrentUser() user: UserProfile, @Param("boardId", zod(idSchema)) boardId: string) {
    return this.boards.permissions(user, boardId);
  }

  @Put("boards/:boardId/permissions")
  setPermission(
    @CurrentUser() user: UserProfile,
    @Param("boardId", zod(idSchema)) boardId: string,
    @Body(zod(boardPermissionSchema)) body: z.infer<typeof boardPermissionSchema>,
  ) {
    return this.boards.setPermission(user, boardId, body.userId, body.role);
  }

  // ── Snapshots ──

  @Get("boards/:boardId/snapshots")
  snapshots(@CurrentUser() user: UserProfile, @Param("boardId", zod(idSchema)) boardId: string) {
    return this.boards.snapshots(user, boardId);
  }

  @Post("boards/:boardId/snapshots")
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  createSnapshot(
    @CurrentUser() user: UserProfile,
    @Param("boardId", zod(idSchema)) boardId: string,
    @Body(zod(createSnapshotSchema)) body: z.infer<typeof createSnapshotSchema>,
  ) {
    return this.boards.createSnapshot(user, boardId, body);
  }

  @Get("boards/:boardId/snapshots/:snapshotId")
  snapshot(
    @CurrentUser() user: UserProfile,
    @Param("boardId", zod(idSchema)) boardId: string,
    @Param("snapshotId", zod(idSchema)) snapshotId: string,
  ) {
    return this.boards.snapshot(user, boardId, snapshotId);
  }

  @Post("boards/:boardId/snapshots/:snapshotId/restore")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  restore(
    @CurrentUser() user: UserProfile,
    @Param("boardId", zod(idSchema)) boardId: string,
    @Param("snapshotId", zod(idSchema)) snapshotId: string,
  ) {
    return this.boards.restoreSnapshot(user, boardId, snapshotId);
  }

  // ── Comments ──

  @Get("boards/:boardId/comments")
  listComments(@CurrentUser() user: UserProfile, @Param("boardId", zod(idSchema)) boardId: string) {
    return this.comments.list(user, boardId);
  }

  @Post("boards/:boardId/comments")
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  createComment(
    @CurrentUser() user: UserProfile,
    @Param("boardId", zod(idSchema)) boardId: string,
    @Body(zod(createCommentSchema)) body: z.infer<typeof createCommentSchema>,
  ) {
    return this.comments.create(user, boardId, body);
  }

  @Post("comments/:commentId/replies")
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  reply(
    @CurrentUser() user: UserProfile,
    @Param("commentId", zod(idSchema)) commentId: string,
    @Body(zod(createReplySchema)) body: z.infer<typeof createReplySchema>,
  ) {
    return this.comments.reply(user, commentId, body.body);
  }

  @Patch("comments/:commentId")
  resolve(
    @CurrentUser() user: UserProfile,
    @Param("commentId", zod(idSchema)) commentId: string,
    @Body(zod(resolveCommentSchema)) body: z.infer<typeof resolveCommentSchema>,
  ) {
    return this.comments.setResolved(user, commentId, body.resolved);
  }

  @Delete("comments/:commentId")
  @HttpCode(204)
  async deleteComment(@CurrentUser() user: UserProfile, @Param("commentId", zod(idSchema)) commentId: string) {
    await this.comments.remove(user, commentId);
  }

  // ── Technical decisions ──

  @Get("boards/:boardId/decisions")
  listDecisions(@CurrentUser() user: UserProfile, @Param("boardId", zod(idSchema)) boardId: string) {
    return this.decisions.list(user, boardId);
  }

  @Post("boards/:boardId/decisions")
  createDecision(
    @CurrentUser() user: UserProfile,
    @Param("boardId", zod(idSchema)) boardId: string,
    @Body(zod(decisionInputSchema)) body: z.infer<typeof decisionInputSchema>,
  ) {
    return this.decisions.create(user, boardId, body);
  }

  @Patch("decisions/:decisionId")
  updateDecision(
    @CurrentUser() user: UserProfile,
    @Param("decisionId", zod(idSchema)) decisionId: string,
    @Body(zod(updateDecisionSchema)) body: z.infer<typeof updateDecisionSchema>,
  ) {
    return this.decisions.update(user, decisionId, body);
  }

  @Delete("decisions/:decisionId")
  @HttpCode(204)
  async deleteDecision(@CurrentUser() user: UserProfile, @Param("decisionId", zod(idSchema)) decisionId: string) {
    await this.decisions.remove(user, decisionId);
  }
}
