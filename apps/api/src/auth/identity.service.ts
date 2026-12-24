import { Inject, Injectable, Logger } from "@nestjs/common";
import { createClerkClient, verifyToken, type ClerkClient } from "@clerk/backend";
import { verifyDevToken } from "@stackframe/shared/dev-token";
import type { UserProfile } from "@stackframe/database";
import { ENV, type Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";

const PROFILE_TTL_MS = 60 * 60 * 1000;

interface ExternalIdentity {
  subject: string;
  /** Profile fields when the token carries them (dev mode); Clerk profiles are fetched. */
  profile?: { email: string; name: string; imageUrl: string | null };
}

/**
 * Verifies bearer tokens and maps the external identity (Clerk user id) to the
 * local UserProfile row, creating or refreshing it as needed. Passwords and
 * credentials never touch this service or the database.
 */
@Injectable()
export class IdentityService {
  private readonly logger = new Logger(IdentityService.name);
  private readonly clerk: ClerkClient | null;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
  ) {
    this.clerk = env.AUTH_MODE === "clerk" && env.CLERK_SECRET_KEY ? createClerkClient({ secretKey: env.CLERK_SECRET_KEY }) : null;
  }

  async verify(token: string): Promise<ExternalIdentity | null> {
    if (this.env.AUTH_MODE === "dev") {
      const identity = verifyDevToken(token, this.env.DEV_AUTH_SECRET ?? "");
      return identity
        ? { subject: identity.sub, profile: { email: identity.email.toLowerCase(), name: identity.name, imageUrl: null } }
        : null;
    }
    try {
      const payload = await verifyToken(token, {
        secretKey: this.env.CLERK_SECRET_KEY,
        jwtKey: this.env.CLERK_JWT_KEY,
        authorizedParties: this.env.webOrigins,
      });
      return typeof payload.sub === "string" ? { subject: payload.sub } : null;
    } catch {
      return null;
    }
  }

  async resolveProfile(identity: ExternalIdentity): Promise<UserProfile> {
    const db = this.prisma.client;
    const existing = await db.userProfile.findUnique({ where: { clerkId: identity.subject } });
    const fresh = existing && Date.now() - existing.syncedAt.getTime() < PROFILE_TTL_MS;
    if (existing && fresh && !identity.profile) return existing;

    const profile = identity.profile ?? (await this.fetchClerkProfile(identity.subject, existing));
    if (
      existing &&
      existing.email === profile.email &&
      existing.name === profile.name &&
      existing.imageUrl === profile.imageUrl &&
      fresh
    ) {
      return existing;
    }
    return db.userProfile.upsert({
      where: { clerkId: identity.subject },
      create: { clerkId: identity.subject, ...profile },
      update: { ...profile, syncedAt: new Date() },
    });
  }

  private async fetchClerkProfile(
    clerkUserId: string,
    existing: UserProfile | null,
  ): Promise<{ email: string; name: string; imageUrl: string | null }> {
    if (!this.clerk) throw new Error("Clerk client is not configured");
    try {
      const user = await this.clerk.users.getUser(clerkUserId);
      const primary = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId) ?? user.emailAddresses[0];
      const email = (primary?.emailAddress ?? "").toLowerCase();
      const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
      return {
        email,
        name: fullName || user.username || email.split("@")[0] || "Stackframe user",
        imageUrl: user.imageUrl ?? null,
      };
    } catch (error) {
      // If Clerk is briefly unreachable, keep serving the cached profile.
      if (existing) {
        this.logger.warn(`Profile refresh failed for ${clerkUserId}; using cached profile`);
        return { email: existing.email, name: existing.name, imageUrl: existing.imageUrl };
      }
      throw error;
    }
  }
}
