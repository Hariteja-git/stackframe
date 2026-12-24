import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { getServerSession } from "@/lib/auth/server";
import { AppSplash, ClientSessionGate } from "@/components/app/session-gate";

/**
 * Everything under /app requires a session. The check runs on the server at
 * request time (inside Suspense, as Cache Components requires); the API
 * enforces authorization on every request regardless.
 */
// Navigations into the app wait on the per-request session check by design.
export const instant = false;

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<AppSplash />}>
      <RequireSession>{children}</RequireSession>
    </Suspense>
  );
}

async function RequireSession({ children }: { children: ReactNode }) {
  const { signedIn } = await getServerSession();
  if (!signedIn) redirect("/sign-in");
  return <ClientSessionGate>{children}</ClientSessionGate>;
}
