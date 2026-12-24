import { Injectable } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";

/**
 * Rate limits per signed-in user rather than per IP, so a team behind one
 * office NAT doesn't share a single budget. Anonymous requests (public routes)
 * are still limited per IP. Runs after AuthGuard, which sets `req.user`.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const user = req.user as { id?: string } | undefined;
    if (user?.id) return `user:${user.id}`;
    return `ip:${String(req.ip ?? "unknown")}`;
  }
}
