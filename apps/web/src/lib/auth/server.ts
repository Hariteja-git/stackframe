import "server-only";
import { auth } from "@clerk/nextjs/server";
import { AUTH_MODE } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";
import { readDevSession } from "./dev-session";

/** Returns whether the current request has a signed-in session. Reads the request, so call it inside <Suspense>. */
export async function getServerSession(): Promise<{ signedIn: boolean }> {
  if (AUTH_MODE === "dev") {
    return { signedIn: (await readDevSession()) !== null };
  }
  if (!serverEnv.clerkConfigured) return { signedIn: false };
  const { userId } = await auth();
  return { signedIn: Boolean(userId) };
}
