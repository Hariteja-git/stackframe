"use client";

import { Fragment, type ReactNode } from "react";
import { mentionPattern, presenceColor, type UserSummary } from "@stackframe/shared";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase() || "?";
}

export function UserAvatar({
  user,
  size = 28,
  className,
  ring,
}: {
  user: Pick<UserSummary, "id" | "name" | "imageUrl"> & { color?: string };
  size?: number;
  className?: string;
  ring?: string;
}) {
  const color = user.color ?? presenceColor(user.id);
  return (
    <Avatar
      className={cn("shrink-0 border border-surface", className)}
      style={{ width: size, height: size, boxShadow: ring ? `0 0 0 2px ${ring}` : undefined }}
    >
      {user.imageUrl && <AvatarImage src={user.imageUrl} alt="" />}
      <AvatarFallback
        className="text-white"
        style={{ background: color, fontSize: Math.max(9, Math.round(size * 0.38)), fontWeight: 600 }}
      >
        {initials(user.name)}
      </AvatarFallback>
    </Avatar>
  );
}

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function timeAgo(iso: string | Date, now = Date.now()): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  const seconds = Math.round((date.getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return "just now";
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return rtf.format(Math.round(seconds / 3600), "hour");
  if (abs < 86_400 * 7) return rtf.format(Math.round(seconds / 86_400), "day");
  return date.toLocaleDateString("en", { month: "short", day: "numeric", year: date.getFullYear() === new Date(now).getFullYear() ? undefined : "numeric" });
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** Renders comment text with `@[Name](id)` tokens shown as mention chips. */
export function MentionText({ body }: { body: string }): ReactNode {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of body.matchAll(new RegExp(mentionPattern.source, "g"))) {
    const index = match.index ?? 0;
    if (index > last) out.push(<Fragment key={`t${last}`}>{body.slice(last, index)}</Fragment>);
    out.push(
      <span key={`m${index}`} className="rounded-[3px] bg-marker-soft px-0.5 font-medium text-ink">
        @{match[1]}
      </span>,
    );
    last = index + match[0].length;
  }
  if (last < body.length) out.push(<Fragment key={`t${last}`}>{body.slice(last)}</Fragment>);
  return <>{out}</>;
}

export function EmptyState({ title, children, action, className }: { title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-start gap-2 rounded-[10px] border border-dashed border-rule-strong px-5 py-6", className)}>
      <p className="font-display text-[17px] font-semibold text-ink">{title}</p>
      {children && <div className="max-w-prose text-[13.5px] leading-relaxed text-graphite">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  return (
    <div role="alert" className="rounded-[10px] border border-destructive/30 bg-destructive/5 px-5 py-4 text-[13.5px]">
      <p className="font-medium text-destructive">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-2 text-[13px] font-medium text-ink underline underline-offset-2">
          Try again
        </button>
      )}
    </div>
  );
}
