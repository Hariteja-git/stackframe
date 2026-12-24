import { type DynamicModule, Global, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ENV, type Env } from "./config/env.js";
import { PrismaService } from "./prisma/prisma.service.js";
import { IdentityService } from "./auth/identity.service.js";
import { RateLimitGuard } from "./common/rate-limit/rate-limit.guard.js";
import { RateLimitStore } from "./common/rate-limit/rate-limit.store.js";
import { AuthGuard } from "./auth/auth.guard.js";
import { AccessService } from "./access/access.service.js";
import { ActivityService } from "./activity/activity.service.js";
import { LiveblocksService } from "./liveblocks/liveblocks.service.js";
import { WorkspacesService } from "./workspaces/workspaces.service.js";
import { WorkspacesController } from "./workspaces/workspaces.controller.js";
import { JoinController } from "./workspaces/join.controller.js";
import { JoinService } from "./workspaces/join.service.js";
import { BoardsService } from "./boards/boards.service.js";
import { BoardsController } from "./boards/boards.controller.js";
import { CommentsService } from "./comments/comments.service.js";
import { DecisionsService } from "./decisions/decisions.service.js";
import { HealthController } from "./health.controller.js";

/**
 * A single module is enough at this size; services are split by domain and all
 * authorization flows through AccessService.
 */
@Global()
@Module({})
export class AppModule {
  static register(env: Env): DynamicModule {
    return {
      module: AppModule,
      controllers: [HealthController, WorkspacesController, BoardsController, JoinController],
      providers: [
        { provide: ENV, useValue: env },
        PrismaService,
        // Counters live in Postgres, so limits hold across the many instances serverless hosting runs.
        RateLimitStore,
        IdentityService,
        AccessService,
        ActivityService,
        LiveblocksService,
        WorkspacesService,
        JoinService,
        BoardsService,
        CommentsService,
        DecisionsService,
        // Order matters: authenticate first so rate limits can be tracked per user.
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_GUARD, useClass: RateLimitGuard },
      ],
      exports: [ENV, PrismaService],
    };
  }
}
