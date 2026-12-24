import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";

/** Shared layout for sign-in and sign-up: the form on paper, with a short reminder of what's inside. */
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,520px)]">
      <section className="graph-paper relative hidden flex-col justify-between border-r border-rule p-10 lg:flex">
        <Link href="/" aria-label="Stackframe home">
          <Wordmark />
        </Link>
        <div className="max-w-md">
          <p className="font-display text-[40px] leading-[1.05] font-semibold tracking-[-0.03em] text-ink">
            Draw the system.
            <br />
            Argue about it in place.
            <br />
            Keep why you chose it.
          </p>
          <p className="mt-5 text-[15px] leading-relaxed text-graphite">
            Stackframe is a shared canvas for software architecture: services, data stores, APIs and queues, the comments on them, and the
            decisions behind them.
          </p>
        </div>
        <p className="text-[12.5px] text-pencil">Boards are private to your workspace unless you share them.</p>
      </section>
      <section className="flex flex-col items-center justify-center bg-paper px-6 py-10">
        <Link href="/" className="mb-8 lg:hidden" aria-label="Stackframe home">
          <Wordmark />
        </Link>
        {children}
      </section>
    </main>
  );
}

export function AuthNotConfigured({ mode = "clerk" }: { mode?: "clerk" | "dev" }) {
  if (mode === "dev") {
    return (
      <div className="w-full max-w-sm rounded-[12px] border border-rule bg-surface p-6" data-testid="auth-not-configured">
        <h1 className="text-[20px] font-semibold text-ink">Development sign-in is off</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-graphite">
          <code className="code-value">AUTH_MODE=dev</code> needs <code className="code-value">DEV_AUTH_SECRET</code> (32+ characters), and
          production builds also need <code className="code-value">ALLOW_DEV_AUTH=true</code>. For real users, switch to Clerk.
        </p>
      </div>
    );
  }
  return (
    <div className="w-full max-w-sm rounded-[12px] border border-rule bg-surface p-6" data-testid="auth-not-configured">
      <h1 className="text-[20px] font-semibold text-ink">Sign-in isn&apos;t set up yet</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-graphite">
        This server runs with <code className="code-value">AUTH_MODE=clerk</code> but has no Clerk keys. Add{" "}
        <code className="code-value">NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and <code className="code-value">CLERK_SECRET_KEY</code> to the
        root <code className="code-value">.env</code>, then restart. See docs/DEVELOPMENT.md.
      </p>
    </div>
  );
}
