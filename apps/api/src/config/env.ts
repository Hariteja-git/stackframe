import { z } from "zod";

const placeholder = (v: string | undefined) => !v || v.startsWith("YOUR_");
const optionalSecret = z
  .string()
  .optional()
  .transform((v) => (placeholder(v) ? undefined : v));

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_PORT: z.coerce.number().int().positive().default(4000),
    NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
    WEB_ORIGIN: z.string().default("http://localhost:3000"),
    DATABASE_URL: z
      .string()
      .refine((v) => !placeholder(v), "DATABASE_URL still contains the placeholder value")
      .refine((v) => /^postgres(ql)?:\/\//.test(v), "DATABASE_URL must be a postgres:// connection string"),
    AUTH_MODE: z.enum(["clerk", "dev"]).default("clerk"),
    CLERK_SECRET_KEY: optionalSecret,
    CLERK_JWT_KEY: optionalSecret,
    DEV_AUTH_SECRET: optionalSecret,
    ALLOW_DEV_AUTH: z
      .string()
      .optional()
      .transform((v) => v === "true"),
    LIVEBLOCKS_SECRET_KEY: optionalSecret,
  })
  .superRefine((env, ctx) => {
    if (env.AUTH_MODE === "clerk" && !env.CLERK_SECRET_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["CLERK_SECRET_KEY"],
        message: "Required when AUTH_MODE=clerk. Copy it from Clerk dashboard → API keys.",
      });
    }
    if (env.AUTH_MODE === "dev") {
      if (!env.DEV_AUTH_SECRET || env.DEV_AUTH_SECRET.length < 32) {
        ctx.addIssue({
          code: "custom",
          path: ["DEV_AUTH_SECRET"],
          message: "AUTH_MODE=dev needs DEV_AUTH_SECRET (at least 32 characters).",
        });
      }
      if (env.NODE_ENV === "production" && !env.ALLOW_DEV_AUTH) {
        ctx.addIssue({
          code: "custom",
          path: ["AUTH_MODE"],
          message: "AUTH_MODE=dev is refused in production. Use Clerk (AUTH_MODE=clerk).",
        });
      }
    }
    if (env.LIVEBLOCKS_SECRET_KEY && !env.LIVEBLOCKS_SECRET_KEY.startsWith("sk_")) {
      ctx.addIssue({ code: "custom", path: ["LIVEBLOCKS_SECRET_KEY"], message: "Liveblocks secret keys start with sk_" });
    }
  });

export type Env = z.infer<typeof envSchema> & { webOrigins: string[] };

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  • ${i.path.join(".") || "env"}: ${i.message}`);
    throw new Error(`Invalid API environment configuration:\n${lines.join("\n")}\nSee .env.example and docs/DEVELOPMENT.md.`);
  }
  const webOrigins = result.data.WEB_ORIGIN.split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  return { ...result.data, webOrigins };
}

export const ENV = Symbol("ENV");
