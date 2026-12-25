import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { RateLimit } from "../common/rate-limit/rate-limit.decorator.js";
import type { UserProfile } from "@stackframe/database";
import {
  acceptInvitationSchema,
  createInvitationSchema,
  createWorkspaceSchema,
  deleteWorkspaceSchema,
  idSchema,
  updateMemberSchema,
  updateWorkspaceSchema,
  type MeResponse,
} from "@stackframe/shared";
import { z } from "zod";
import { CurrentUser, Public } from "../auth/auth.guard.js";
import { zod } from "../common/zod.pipe.js";
import { userSummary } from "../common/serialize.js";
import { WorkspacesService } from "./workspaces.service.js";
import { ActivityService } from "../activity/activity.service.js";
import { BoardsService } from "../boards/boards.service.js";
import { AccessService } from "../access/access.service.js";

const tokenParam = z.string().min(20).max(200);

@Controller()
export class WorkspacesController {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly activity: ActivityService,
    private readonly boards: BoardsService,
    private readonly access: AccessService,
  ) {}

  @Get("me")
  async me(@CurrentUser() user: UserProfile): Promise<MeResponse> {
    return { user: userSummary(user), workspaces: await this.workspaces.listForUser(user.id) };
  }

  @Post("me/presence")
  @HttpCode(204)
  async heartbeat(@CurrentUser() user: UserProfile) {
    await this.workspaces.heartbeat(user.id);
  }

  @Delete("me/presence")
  @HttpCode(204)
  async goOffline(@CurrentUser() user: UserProfile) {
    await this.workspaces.goOffline(user.id);
  }

  @Post("workspaces")
  @RateLimit({ limit: 10, ttl: 60_000 })
  create(@CurrentUser() user: UserProfile, @Body(zod(createWorkspaceSchema)) body: z.infer<typeof createWorkspaceSchema>) {
    return this.workspaces.create(user, body);
  }

  @Get("workspaces/:workspaceId")
  get(@CurrentUser() user: UserProfile, @Param("workspaceId", zod(idSchema)) id: string) {
    return this.workspaces.get(user.id, id);
  }

  @Patch("workspaces/:workspaceId")
  rename(
    @CurrentUser() user: UserProfile,
    @Param("workspaceId", zod(idSchema)) id: string,
    @Body(zod(updateWorkspaceSchema)) body: z.infer<typeof updateWorkspaceSchema>,
  ) {
    return this.workspaces.rename(user.id, id, body.name);
  }

  @Delete("workspaces/:workspaceId")
  @HttpCode(204)
  async remove(
    @CurrentUser() user: UserProfile,
    @Param("workspaceId", zod(idSchema)) id: string,
    @Body(zod(deleteWorkspaceSchema)) body: z.infer<typeof deleteWorkspaceSchema>,
  ) {
    await this.workspaces.remove(user.id, id, body.confirmName);
  }

  @Get("workspaces/:workspaceId/activity")
  async workspaceActivity(@CurrentUser() user: UserProfile, @Param("workspaceId", zod(idSchema)) id: string) {
    await this.access.requireWorkspace(user.id, id, "workspace.view");
    const visible = await this.boards.list(user.id, id);
    return this.activity.listForWorkspace(id, new Set(visible.map((b) => b.id)));
  }

  // ── Members ──

  @Get("workspaces/:workspaceId/members")
  members(@CurrentUser() user: UserProfile, @Param("workspaceId", zod(idSchema)) id: string) {
    return this.workspaces.members(user.id, id);
  }

  @Patch("workspaces/:workspaceId/members/:userId")
  changeRole(
    @CurrentUser() user: UserProfile,
    @Param("workspaceId", zod(idSchema)) id: string,
    @Param("userId", zod(idSchema)) memberId: string,
    @Body(zod(updateMemberSchema)) body: z.infer<typeof updateMemberSchema>,
  ) {
    return this.workspaces.changeRole(user, id, memberId, body.role);
  }

  @Delete("workspaces/:workspaceId/members/:userId")
  @HttpCode(204)
  async removeMember(
    @CurrentUser() user: UserProfile,
    @Param("workspaceId", zod(idSchema)) id: string,
    @Param("userId", zod(idSchema)) memberId: string,
  ) {
    await this.workspaces.removeMember(user, id, memberId);
  }

  // ── Invitations ──

  @Get("workspaces/:workspaceId/invitations")
  invitations(@CurrentUser() user: UserProfile, @Param("workspaceId", zod(idSchema)) id: string) {
    return this.workspaces.invitations(user.id, id);
  }

  @Post("workspaces/:workspaceId/invitations")
  @RateLimit({ limit: 20, ttl: 60 * 60_000 })
  invite(
    @CurrentUser() user: UserProfile,
    @Param("workspaceId", zod(idSchema)) id: string,
    @Body(zod(createInvitationSchema)) body: z.infer<typeof createInvitationSchema>,
  ) {
    return this.workspaces.invite(user, id, body);
  }

  @Delete("workspaces/:workspaceId/invitations/:invitationId")
  @HttpCode(204)
  async revoke(
    @CurrentUser() user: UserProfile,
    @Param("workspaceId", zod(idSchema)) id: string,
    @Param("invitationId", zod(idSchema)) invitationId: string,
  ) {
    await this.workspaces.revokeInvitation(user.id, id, invitationId);
  }

  @Public()
  @Get("invitations/:token")
  @RateLimit({ limit: 30, ttl: 60_000 })
  preview(@Param("token", zod(tokenParam)) token: string) {
    return this.workspaces.previewInvitation(token);
  }

  @Post("invitations/accept")
  @RateLimit({ limit: 10, ttl: 60_000 })
  accept(@CurrentUser() user: UserProfile, @Body(zod(acceptInvitationSchema)) body: z.infer<typeof acceptInvitationSchema>) {
    return this.workspaces.acceptInvitation(user, body.token);
  }

  // ── Notifications ──

  @Get("notifications")
  notifications(@CurrentUser() user: UserProfile) {
    return this.activity.listNotifications(user.id);
  }

  @Post("notifications/read")
  @HttpCode(204)
  async markRead(
    @CurrentUser() user: UserProfile,
    @Body(zod(z.object({ ids: z.union([z.literal("all"), z.array(idSchema).max(100)]) }))) body: { ids: string[] | "all" },
  ) {
    await this.activity.markRead(user.id, body.ids);
  }
}
