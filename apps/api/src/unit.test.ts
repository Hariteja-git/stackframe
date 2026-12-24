import { HttpException, HttpStatus } from "@nestjs/common";
import { createWorkspaceSchema } from "@stackframe/shared";
import { signDevToken, verifyDevToken } from "@stackframe/shared/dev-token";
import { loadEnv } from "./config/env.js";
import { ApiExceptionFilter, errors } from "./common/errors.js";
import { ZodPipe } from "./common/zod.pipe.js";

const base = { DATABASE_URL: "postgresql://u:p@localhost:5432/db" };

describe("environment validation", () => {
  it("requires a Clerk secret in clerk mode", () => {
    expect(() => loadEnv({ ...base, AUTH_MODE: "clerk" })).toThrow(/CLERK_SECRET_KEY/);
  });

  it("treats placeholder values as missing", () => {
    expect(() => loadEnv({ DATABASE_URL: "YOUR_PRISMA_POSTGRES_CONNECTION_STRING", AUTH_MODE: "dev" })).toThrow(/DATABASE_URL/);
    expect(() => loadEnv({ ...base, AUTH_MODE: "clerk", CLERK_SECRET_KEY: "YOUR_CLERK_SECRET_KEY" })).toThrow(/CLERK_SECRET_KEY/);
  });

  it("refuses dev auth in production", () => {
    expect(() =>
      loadEnv({ ...base, NODE_ENV: "production", AUTH_MODE: "dev", DEV_AUTH_SECRET: "x".repeat(40) }),
    ).toThrow(/refused in production/);
  });

  it("parses comma-separated web origins", () => {
    const env = loadEnv({ ...base, AUTH_MODE: "dev", DEV_AUTH_SECRET: "x".repeat(40), WEB_ORIGIN: "http://a.test, http://b.test" });
    expect(env.webOrigins).toEqual(["http://a.test", "http://b.test"]);
    expect(env.LIVEBLOCKS_SECRET_KEY).toBeUndefined();
  });
});

describe("dev tokens (test double)", () => {
  const secret = "s".repeat(40);
  it("round-trips and rejects tampering", () => {
    const token = signDevToken({ sub: "dev_abc", email: "a@b.co", name: "A" }, secret);
    expect(verifyDevToken(token, secret)?.sub).toBe("dev_abc");
    expect(verifyDevToken(token, "t".repeat(40))).toBeNull();
    const [p, body, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "dev_admin", email: "x", name: "x", exp: 9e9 })).toString("base64url");
    expect(verifyDevToken(`${p}.${forged}.${sig}`, secret)).toBeNull();
    expect(body).toBeTruthy();
  });

  it("rejects expired tokens", () => {
    const token = signDevToken({ sub: "dev_abc", email: "a@b.co", name: "A" }, secret, -10);
    expect(verifyDevToken(token, secret)).toBeNull();
  });
});

describe("ZodPipe", () => {
  it("returns parsed data and raises 422 with field paths", () => {
    const pipe = new ZodPipe(createWorkspaceSchema);
    expect(pipe.transform({ name: " A ", type: "TEAM" })).toEqual({ name: "A", type: "TEAM" });
    try {
      pipe.transform({ name: "" });
      throw new Error("expected failure");
    } catch (error) {
      expect((error as HttpException).getStatus()).toBe(422);
    }
  });
});

describe("ApiExceptionFilter", () => {
  function run(exception: unknown) {
    const res = { statusCode: 0, body: undefined as unknown, status(c: number) { this.statusCode = c; return this; }, json(b: unknown) { this.body = b; } };
    const host = { switchToHttp: () => ({ getResponse: () => res }) };
    new ApiExceptionFilter().catch(exception, host as never);
    return res;
  }

  it("maps domain, Prisma and unknown errors to the standard shape", () => {
    expect(run(errors.notFound("Board"))).toMatchObject({ statusCode: 404, body: { error: { code: "not_found", message: "Board not found." } } });
    expect(run({ code: "P2002" })).toMatchObject({ statusCode: 409 });
    expect(run(new HttpException("slow down", HttpStatus.TOO_MANY_REQUESTS))).toMatchObject({ statusCode: 429, body: { error: { code: "rate_limited" } } });
    const unknown = run(new Error("db password leaked in message"));
    expect(unknown.statusCode).toBe(500);
    expect(JSON.stringify(unknown.body)).not.toContain("password");
  });
});
