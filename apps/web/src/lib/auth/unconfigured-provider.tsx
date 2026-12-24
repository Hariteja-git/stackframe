"use client";

import { useMemo, type ReactNode } from "react";
import { SessionContext, type Session } from "./session-context";

/**
 * Used when AUTH_MODE=clerk but no Clerk publishable key is set. Nobody can
 * sign in; the sign-in page explains which variables to add. This keeps the
 * public pages usable instead of crashing the whole app.
 */
export function UnconfiguredSessionProvider({ children }: { children: ReactNode }) {
  const session = useMemo<Session>(
    () => ({
      mode: "clerk",
      isLoaded: true,
      isSignedIn: false,
      user: null,
      getToken: async () => null,
      signOut: async () => undefined,
    }),
    [],
  );
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
