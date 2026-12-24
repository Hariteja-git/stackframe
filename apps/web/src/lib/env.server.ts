import "server-only";

const placeholder = (v: string | undefined) => !v || v.startsWith("YOUR_");

/** Server-only configuration. Never import from client components. */
export const serverEnv = {
  apiUrl: (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, ""),
  devAuthSecret: placeholder(process.env.DEV_AUTH_SECRET) ? undefined : process.env.DEV_AUTH_SECRET,
  allowDevAuth: process.env.ALLOW_DEV_AUTH === "true",
  clerkConfigured: !placeholder(process.env.CLERK_SECRET_KEY) && !placeholder(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY),
  isProduction: process.env.NODE_ENV === "production",
};

/** The development sign-in double is refused in production builds unless explicitly allowed for E2E. */
export function devAuthAvailable(): boolean {
  if (!serverEnv.devAuthSecret || serverEnv.devAuthSecret.length < 32) return false;
  return !serverEnv.isProduction || serverEnv.allowDevAuth;
}
