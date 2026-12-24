import { Body, Controller, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { UserProfile } from "@stackframe/database";
import { admitJoinRequestSchema, idSchema, joinLinkSettingsSchema, joinRequestSchema } from "@stackframe/shared";
import { z } from "zod";
import { CurrentUser, Public } from "../auth/auth.guard.js";
import { zod } from "../common/zod.pipe.js";
import { JoinService } from "./join.service.js";

const tokenParam = z.string().min(20).max(200);

/** Join links and the waiting room. */
@Controller()
export class JoinController {
  constructor(private readonly join: JoinService) {}

  @Get("workspaces/:workspaceId/join-link")
  link(@CurrentUser() user: UserProfile, @Param("workspaceId", zod(idSchema)) id: string) {
    return this.join.getLink(user.id, id);
  }

  @Put("workspaces/:workspaceId/join-link")
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  setLink(
    @CurrentUser() user: UserProfile,
    @Param("workspaceId", zod(idSchema)) id: string,
    @Body(zod(joinLinkSettingsSchema)) body: z.infer<typeof joinLinkSettingsSchema>,
  ) {
    return this.join.setLink(user.id, id, body.enabled);
  }

  @Get("workspaces/:workspaceId/join-requests")
  pending(@CurrentUser() user: UserProfile, @Param("workspaceId", zod(idSchema)) id: string) {
    return this.join.pending(user.id, id);
  }

  @Post("workspaces/:workspaceId/join-requests/:requestId/admit")
  @HttpCode(204)
  async admit(
    @CurrentUser() user: UserProfile,
    @Param("workspaceId", zod(idSchema)) id: string,
    @Param("requestId", zod(idSchema)) requestId: string,
    @Body(zod(admitJoinRequestSchema)) body: z.infer<typeof admitJoinRequestSchema>,
  ) {
    await this.join.admit(user, id, requestId, body.role);
  }

  @Post("workspaces/:workspaceId/join-requests/:requestId/deny")
  @HttpCode(204)
  async deny(
    @CurrentUser() user: UserProfile,
    @Param("workspaceId", zod(idSchema)) id: string,
    @Param("requestId", zod(idSchema)) requestId: string,
  ) {
    await this.join.deny(user, id, requestId);
  }

  @Public()
  @Get("join/:token")
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  preview(@Param("token", zod(tokenParam)) token: string) {
    return this.join.preview(token);
  }

  @Post("join/:token")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  request(
    @CurrentUser() user: UserProfile,
    @Param("token", zod(tokenParam)) token: string,
    @Body(zod(joinRequestSchema)) body: z.infer<typeof joinRequestSchema>,
  ) {
    return this.join.request(user, token, body.boardId);
  }

  /** Polled by the waiting room screen. */
  @Get("join-requests/:requestId")
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  mine(@CurrentUser() user: UserProfile, @Param("requestId", zod(idSchema)) requestId: string) {
    return this.join.mine(user.id, requestId);
  }
}
