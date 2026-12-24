"use client";

import { createContext, useContext } from "react";

export interface SessionUser {
  name: string;
  email: string;
  imageUrl: string | null;
}

export interface Session {
  mode: "clerk" | "dev";
  isLoaded: boolean;
  isSignedIn: boolean;
  /** Display-only identity from the auth provider. Authorization always comes from the API. */
  user: SessionUser | null;
  getToken: () => Promise<string | null>;
  signOut: () => Promise<void>;
  /** Opens the provider's account management UI, if it has one. */
  openProfile?: () => void;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside an auth provider");
  return session;
}
