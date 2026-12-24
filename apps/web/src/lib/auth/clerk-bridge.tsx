"use client";

import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import { useMemo, type ReactNode } from "react";
import { SessionContext, type Session } from "./session-context";

/** Adapts Clerk's hooks to the app's Session interface. */
export function ClerkSessionBridge({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, getToken, signOut } = useAuth();
  const { user } = useUser();
  const clerk = useClerk();

  const session = useMemo<Session>(
    () => ({
      mode: "clerk",
      isLoaded,
      isSignedIn: Boolean(isSignedIn),
      user: user
        ? {
            name: user.fullName || user.username || user.primaryEmailAddress?.emailAddress || "You",
            email: user.primaryEmailAddress?.emailAddress ?? "",
            imageUrl: user.imageUrl ?? null,
          }
        : null,
      getToken: () => getToken(),
      signOut: () => signOut({ redirectUrl: "/" }),
      openProfile: () => clerk.openUserProfile(),
    }),
    [isLoaded, isSignedIn, user, getToken, signOut, clerk],
  );
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
