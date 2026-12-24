import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { devSubjectFor, signDevToken } from "@stackframe/shared/dev-token";
import { AUTH_MODE } from "@/lib/env";
import { devAuthAvailable, serverEnv } from "@/lib/env.server";
import { DEV_COOKIE } from "@/lib/auth/dev-session";

/**
 * TEST DOUBLE — development sign-in. Issues a signed dev token for an email
 * address without a password. Disabled unless AUTH_MODE=dev, and refused in
 * production builds unless ALLOW_DEV_AUTH=true (used only for E2E runs).
 */
const bodySchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(60),
  email: z.email("Enter a valid email address").trim().toLowerCase(),
});

function unavailable() {
  return NextResponse.json(
    { error: { code: "not_found", message: "Development sign-in is not enabled." } },
    { status: 404 },
  );
}

export async function POST(request: NextRequest) {
  if (AUTH_MODE !== "dev" || !devAuthAvailable()) return unavailable();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "validation_failed", message: parsed.error.issues[0]?.message ?? "Invalid input" } },
      { status: 422 },
    );
  }
  const { name, email } = parsed.data;
  const token = signDevToken({ sub: devSubjectFor(email), email, name }, serverEnv.devAuthSecret!);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(DEV_COOKIE, token, {
    httpOnly: false,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return response;
}

export async function DELETE() {
  if (AUTH_MODE !== "dev") return unavailable();
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(DEV_COOKIE);
  return response;
}
