/**
 * Public, browser-safe configuration. Only NEXT_PUBLIC_* values may appear here;
 * they are inlined at build time. Secrets live in env.server.ts.
 */
const placeholder = (v: string | undefined) => !v || v.startsWith("YOUR_");

export const AUTH_MODE: "clerk" | "dev" = process.env.NEXT_PUBLIC_AUTH_MODE === "dev" ? "dev" : "clerk";

export const publicEnv = {
  appUrl: (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  apiUrl: (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, ""),
  clerkPublishableKey: placeholder(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)
    ? undefined
    : process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
};
