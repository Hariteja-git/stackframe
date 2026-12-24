"use client";

import { useCallback, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { SessionContext, type Session, type SessionUser } from "./session-context";

/**
 * TEST DOUBLE — session provider for AUTH_MODE=dev. Reads the signed dev token
 * from its cookie. The API verifies the signature; the payload decoded here is
 * used only for display.
 */
const COOKIE = "sf_dev_session";

function readToken(): string | null {
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${COOKIE}=`));
  return match ? decodeURIComponent(match.slice(COOKIE.length + 1)) : null;
}

function decode(token: string | null): SessionUser | null {
  if (!token) return null;
  try {
    const body = (token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
    const json = JSON.parse(new TextDecoder().decode(bytes)) as { name: string; email: string };
    return { name: json.name, email: json.email, imageUrl: null };
  } catch {
    return null;
  }
}

// Cookies have no change event: re-read when the tab regains focus (sign-out in
// another tab) and when this tab signs out.
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("focus", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("focus", listener);
  };
}
const notify = () => listeners.forEach((l) => l());
const noopSubscribe = () => () => undefined;

export function DevSessionProvider({ children }: { children: ReactNode }) {
  const token = useSyncExternalStore(subscribe, readToken, () => null);
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);

  const getToken = useCallback(async () => readToken(), []);
  const signOut = useCallback(async () => {
    await fetch("/api/dev-auth", { method: "DELETE" });
    notify();
  }, []);

  const session = useMemo<Session>(
    () => ({
      mode: "dev",
      isLoaded: hydrated,
      isSignedIn: Boolean(token),
      user: decode(token),
      getToken,
      signOut,
    }),
    [hydrated, token, getToken, signOut],
  );
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
