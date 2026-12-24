"use client";

import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/auth/session-context";

export function SiteHeader() {
  const { isLoaded, isSignedIn } = useSession();
  return (
    <header className="relative z-10 mx-auto flex max-w-[1240px] items-center gap-6 px-5 py-5 sm:px-8">
      <Link href="/" aria-label="Stackframe home">
        <Wordmark />
      </Link>
      <nav className="ml-6 hidden items-center gap-6 text-[14px] text-graphite md:flex" aria-label="Main">
        <Link href="/#board" className="hover:text-ink">
          Product
        </Link>
        <Link href="/#how" className="hover:text-ink">
          How it works
        </Link>
        <Link href="/pricing" className="hover:text-ink">
          Pricing
        </Link>
      </nav>
      <div className="ml-auto flex items-center gap-2">
        {isLoaded && isSignedIn ? (
          <Button asChild>
            <Link href="/app">Open Stackframe</Link>
          </Button>
        ) : (
          <>
            <Button asChild variant="ghost" className="text-ink">
              <Link href="/sign-in">Sign in</Link>
            </Button>
            <Button asChild>
              <Link href="/sign-up">Start a board</Link>
            </Button>
          </>
        )}
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-8 gap-y-3 px-5 py-8 text-[13px] text-graphite sm:px-8">
        <Wordmark className="[&_span]:text-[16px]" />
        <span>Where software takes shape.</span>
        <nav className="ml-auto flex gap-5" aria-label="Footer">
          <Link href="/pricing" className="hover:text-ink">
            Pricing
          </Link>
          <Link href="/sign-in" className="hover:text-ink">
            Sign in
          </Link>
        </nav>
      </div>
    </footer>
  );
}
