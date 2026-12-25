"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { BrandMark } from "@/components/brand";
import { useSession } from "@/lib/auth/session-context";
import { PresenceHeartbeat } from "@/lib/presence";

export function AppSplash() {
  return (
    <div className="graph-paper flex min-h-dvh items-center justify-center" aria-busy="true" role="status">
      <BrandMark className="size-9 animate-pulse text-ink" />
      <span className="sr-only">Loading Stackframe</span>
    </div>
  );
}

/** Client-side counterpart of the server check: waits for the auth SDK and handles sign-out in another tab. */
export function ClientSessionGate({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (isLoaded && !isSignedIn) router.replace("/sign-in");
  }, [isLoaded, isSignedIn, router]);
  if (!isLoaded || !isSignedIn) return <AppSplash />;
  return (
    <>
      <PresenceHeartbeat />
      {children}
    </>
  );
}
