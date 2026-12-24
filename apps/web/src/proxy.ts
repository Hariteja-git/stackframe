import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

/**
 * Clerk needs its middleware so `auth()` works in server components. Route
 * protection itself happens at each resource (the /app layout and the API), as
 * Clerk recommends. In dev-auth mode, or before Clerk keys are set, it passes requests through.
 */
const clerkConfigured = [process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, process.env.CLERK_SECRET_KEY].every(
  (v) => Boolean(v) && !v!.startsWith("YOUR_"),
);

// Without Clerk keys nobody can sign in; the sign-in page explains what to configure.
export default process.env.NEXT_PUBLIC_AUTH_MODE !== "dev" && clerkConfigured ? clerkMiddleware() : () => NextResponse.next();

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
