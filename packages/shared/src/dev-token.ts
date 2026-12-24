import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * TEST DOUBLE — development/E2E authentication tokens.
 *
 * Used only when AUTH_MODE=dev. Lets automated tests and offline development
 * sign in without Clerk. Production deployments use Clerk session tokens and
 * the API refuses dev mode when NODE_ENV=production (unless ALLOW_DEV_AUTH is
 * set explicitly for an E2E run). Node-only: import from
 * "@stackframe/shared/dev-token", never from browser code.
 */

export interface DevIdentity {
  sub: string;
  email: string;
  name: string;
}

interface DevPayload extends DevIdentity {
  iat: number;
  exp: number;
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function signDevToken(identity: DevIdentity, secret: string, ttlSeconds = 60 * 60 * 24 * 7): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: DevPayload = { ...identity, iat: now, exp: now + ttlSeconds };
  const body = b64(JSON.stringify(payload));
  return `dev.${body}.${sign(body, secret)}`;
}

export function verifyDevToken(token: string, secret: string): DevIdentity | null {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "dev") return null;
  const [, body, signature] = parts as [string, string, string];
  const expected = Buffer.from(sign(body, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as DevPayload;
    if (typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (!/^dev_[a-z0-9_-]{1,60}$/i.test(payload.sub)) return null;
    return { sub: payload.sub, email: payload.email, name: payload.name };
  } catch {
    return null;
  }
}

/** Derives a stable dev subject from an email address. */
export function devSubjectFor(email: string): string {
  return `dev_${createHmac("sha256", "stackframe-dev-subject").update(email.trim().toLowerCase()).digest("hex").slice(0, 24)}`;
}
