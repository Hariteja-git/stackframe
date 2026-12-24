import type { UserProfile } from "@stackframe/database";
import type { UserSummary } from "@stackframe/shared";

export function userSummary(user: Pick<UserProfile, "id" | "name" | "email" | "imageUrl">): UserSummary {
  return { id: user.id, name: user.name, email: user.email, imageUrl: user.imageUrl };
}

export const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);

export const userSelect = { id: true, name: true, email: true, imageUrl: true } as const;
