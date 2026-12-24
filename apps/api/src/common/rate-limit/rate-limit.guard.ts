import { type CanActivate, type ExecutionContext, HttpException, HttpStatus, Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";
import { ENV, type Env } from "../../config/env.js";
import { RATE_LIMIT, type RateLimitOptions, SKIP_RATE_LIMIT } from "./rate-limit.decorator.js";
import { RateLimitStore } from "./rate-limit.store.js";

const DEFAULT_LIMIT: RateLimitOptions = { limit: 300, ttl: 60_000 };

/**
 * Rate limits per signed-in user rather than per IP, so a team behind one office
 * NAT doesn't share a single budget. Anonymous requests (public routes) are limited
 * per IP. Runs after AuthGuard, which sets `req.user`. Off in the test environment
 * so suites can run quickly.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly store: RateLimitStore,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.env.NODE_ENV === "test" || context.getType() !== "http") return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(SKIP_RATE_LIMIT, targets)) return true;
    const { limit, ttl } = this.reflector.getAllAndOverride<RateLimitOptions>(RATE_LIMIT, targets) ?? DEFAULT_LIMIT;

    const req = context.switchToHttp().getRequest<Request & { user?: { id?: string } }>();
    const res = context.switchToHttp().getResponse<Response>();
    const who = req.user?.id ? `user:${req.user.id}` : `ip:${req.ip ?? "unknown"}`;
    const { hits, secondsLeft } = await this.store.hit(`${context.getClass().name}.${context.getHandler().name}:${who}`, ttl);

    res.setHeader("X-RateLimit-Limit", limit);
    res.setHeader("X-RateLimit-Remaining", Math.max(0, limit - hits));
    res.setHeader("X-RateLimit-Reset", secondsLeft);
    if (hits > limit) {
      res.setHeader("Retry-After", secondsLeft);
      throw new HttpException("Too many requests", HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
