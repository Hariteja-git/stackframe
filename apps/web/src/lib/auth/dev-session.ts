import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { verifyDevToken, type DevIdentity } from "@stackframe/shared/dev-token";
import { devAuthAvailable, serverEnv } from "@/lib/env.server";

/**
 * TEST DOUBLE — the dev-mode session cookie. Holds a signed dev token that the
 * browser sends to the API as a bearer token. Readable by JS on purpose (the
 * client attaches it to API calls); only ever used when AUTH_MODE=dev.
 */
export const DEV_COOKIE = "sf_dev_session";

export async function readDevSession(): Promise<{ token: string; identity: DevIdentity } | null> {
  if (!devAuthAvailable()) return null;
  const token = (await cookies()).get(DEV_COOKIE)?.value;
  if (!token) return null;
  // Token expiry compares against the current time, which must be read per request.
  await io();
  const identity = verifyDevToken(token, serverEnv.devAuthSecret!);
  return identity ? { token, identity } : null;
}
