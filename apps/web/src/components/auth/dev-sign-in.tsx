"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeRedirect } from "@/lib/safe-redirect";

/**
 * TEST DOUBLE — the development sign-in form (AUTH_MODE=dev). It asks only for
 * a name and email; there is no password. Never enabled with real users.
 */
export function DevSignIn({ mode }: { mode: "sign-in" | "sign-up" }) {
  const params = useSearchParams();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/dev-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        setError(body?.error?.message ?? "Sign-in failed.");
        setPending(false);
        return;
      }
      // Full navigation so the session provider re-reads the new cookie.
      window.location.assign(safeRedirect(params.get("redirect_url")));
    } catch {
      setError("Couldn't reach the server. Check that it is running.");
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} className="w-full max-w-sm space-y-5" data-testid="dev-sign-in">
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.02em] text-ink">{mode === "sign-in" ? "Sign in" : "Create your account"}</h1>
        <p className="mt-2 rounded-[6px] border border-dashed border-rule-strong bg-surface px-3 py-2 text-[12.5px] leading-relaxed text-graphite">
          Development sign-in. This server runs with <code className="code-value">AUTH_MODE=dev</code>, so there is no password and no email
          check. Use Clerk for anything real.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="dev-name">Name</Label>
        <Input id="dev-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} className="bg-surface" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="dev-email">Email</Label>
        <Input id="dev-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="bg-surface" />
      </div>
      {error && (
        <p className="text-[13px] text-destructive" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" className="h-10 w-full" disabled={pending}>
        {pending ? "Signing in…" : "Continue"}
      </Button>
    </form>
  );
}
