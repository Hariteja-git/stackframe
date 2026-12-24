import { cn } from "@/lib/utils";

/**
 * The Stackframe mark: three frames offset like a call stack, the active
 * (top) frame marked in highlighter yellow.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-6", className)} aria-hidden fill="none">
      <rect x="3" y="15" width="17" height="13" rx="2" stroke="currentColor" strokeWidth="2" />
      <rect x="8" y="9.5" width="17" height="13" rx="2" fill="var(--surface)" stroke="currentColor" strokeWidth="2" />
      <rect x="13" y="4" width="16" height="13" rx="2" fill="var(--marker)" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2 text-ink", className)}>
      <BrandMark />
      <span className="font-display text-[19px] font-semibold tracking-[-0.03em]">Stackframe</span>
    </span>
  );
}
