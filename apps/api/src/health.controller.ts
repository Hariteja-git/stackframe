import { Controller, Get, Inject } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import { Public } from "./auth/auth.guard.js";
import { ENV, type Env } from "./config/env.js";
import { PrismaService } from "./prisma/prisma.service.js";

@Controller("health")
@SkipThrottle()
export class HealthController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @Get()
  async health() {
    await this.prisma.client.$queryRaw`SELECT 1`;
    return {
      status: "ok",
      authMode: this.env.AUTH_MODE,
      realtime: Boolean(this.env.LIVEBLOCKS_SECRET_KEY),
    };
  }
}
