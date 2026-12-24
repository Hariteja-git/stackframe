"use client";

import { useRef, useState } from "react";
import type { MemberSummary } from "@stackframe/shared";
import { Button } from "@/components/ui/button";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { UserAvatar } from "@/components/common";
import { encodeMentions, type Mention } from "@/lib/mentions";
import { cn } from "@/lib/utils";

export function CommentComposer({
  members,
  placeholder,
  submitLabel,
  pending,
  onSubmit,
  autoFocus,
  compact,
}: {
  members: MemberSummary[];
  placeholder: string;
  submitLabel: string;
  pending: boolean;
  onSubmit: (body: string) => Promise<unknown>;
  autoFocus?: boolean;
  compact?: boolean;
}) {
  const [text, setText] = useState("");
  const [mentions, setMentions] = useState<Mention[]>([]);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLTextAreaElement>(null);

  const matches =
    query === null ? [] : members.filter((m) => m.user.name.toLowerCase().includes(query.toLowerCase())).slice(0, 6);

  const updateQuery = (value: string, caret: number) => {
    const before = value.slice(0, caret);
    const at = /(^|\s)@([\w.-]{0,30})$/.exec(before);
    setQuery(at ? (at[2] ?? "") : null);
    setActive(0);
  };

  const pick = (member: MemberSummary) => {
    const el = ref.current;
    if (!el) return;
    const caret = el.selectionStart;
    const before = text.slice(0, caret).replace(/@([\w.-]{0,30})$/, `@${member.user.name} `);
    const next = before + text.slice(caret);
    setText(next);
    setMentions((m) => (m.some((x) => x.id === member.userId) ? m : [...m, { id: member.userId, name: member.user.name }]));
    setQuery(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(before.length, before.length);
    });
  };

  const submit = async () => {
    const body = encodeMentions(text.trim(), mentions);
    if (!body) return;
    try {
      await onSubmit(body);
    } catch {
      return; // keep the draft so nothing is lost; the caller shows the error
    }
    setText("");
    setMentions([]);
  };

  return (
    <div className="relative">
      <AutoTextarea
        ref={ref}
        value={text}
        autoFocus={autoFocus}
        rows={compact ? 2 : 3}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={4000}
        className="min-h-0 bg-surface text-[13px] leading-relaxed"
        onChange={(e) => {
          setText(e.target.value);
          updateQuery(e.target.value, e.target.selectionStart);
        }}
        onKeyDown={(e) => {
          if (matches.length) {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => (a + 1) % matches.length);
              return;
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => (a - 1 + matches.length) % matches.length);
              return;
            }
            if (e.key === "Enter" || e.key === "Tab") {
              e.preventDefault();
              pick(matches[active]!);
              return;
            }
            if (e.key === "Escape") {
              e.stopPropagation();
              setQuery(null);
              return;
            }
          }
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void submit();
          }
        }}
      />
      {matches.length > 0 && (
        <ul
          role="listbox"
          aria-label="Mention a member"
          className="absolute bottom-full left-0 z-20 mb-1 w-64 overflow-hidden rounded-[8px] border border-rule bg-surface py-1 shadow-[var(--shadow-float)]"
        >
          {matches.map((m, i) => (
            <li key={m.userId} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(m);
                }}
                className={cn("flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[13px]", i === active && "bg-marker-soft")}
              >
                <UserAvatar user={m.user} size={20} />
                <span className="truncate">{m.user.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-[11px] text-pencil">Type @ to mention · Ctrl+Enter to send</span>
        <Button size="sm" onClick={() => void submit()} disabled={pending || !text.trim()}>
          {pending ? "Sending…" : submitLabel}
        </Button>
      </div>
    </div>
  );
}
