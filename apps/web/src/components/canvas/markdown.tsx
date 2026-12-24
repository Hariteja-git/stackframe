import { Fragment, type ReactNode } from "react";

/**
 * A deliberately small markdown renderer for notes: headings, bullet lists,
 * **bold**, _italic_, `code` and [links](https://…). It produces React
 * elements (never raw HTML) and only links to http(s) URLs.
 */

const INLINE = /(\*\*[^*]+\*\*|_[^_]+_|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;

export function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function inline(text: string, keyPrefix: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    const key = `${keyPrefix}-${i}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={key}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("_") && part.endsWith("_") && part.length > 2) return <em key={key}>{part.slice(1, -1)}</em>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2)
      return (
        <code key={key} className="code-value rounded bg-paper-deep px-1 py-px">
          {part.slice(1, -1)}
        </code>
      );
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    if (link) {
      const href = safeHref(link[2]!);
      return href ? (
        <a key={key} href={href} target="_blank" rel="noopener noreferrer nofollow" className="underline decoration-marker-deep underline-offset-2 hover:bg-marker-soft">
          {link[1]}
        </a>
      ) : (
        <Fragment key={key}>{link[1]}</Fragment>
      );
    }
    return <Fragment key={key}>{part}</Fragment>;
  });
}

export function Markdown({ source, className }: { source: string; className?: string }) {
  const blocks: ReactNode[] = [];
  let list: ReactNode[] = [];
  const flush = (key: string) => {
    if (list.length) {
      blocks.push(
        <ul key={`ul-${key}`} className="ml-4 list-disc space-y-0.5 marker:text-pencil">
          {list}
        </ul>,
      );
      list = [];
    }
  };
  source.split("\n").forEach((line, i) => {
    const trimmed = line.trim();
    if (/^[-*] /.test(trimmed)) {
      list.push(<li key={i}>{inline(trimmed.slice(2), `li${i}`)}</li>);
      return;
    }
    flush(String(i));
    if (!trimmed) return;
    const heading = /^(#{1,3}) (.*)$/.exec(trimmed);
    if (heading) {
      blocks.push(
        <p key={i} className="font-display text-[0.95em] font-semibold text-ink">
          {inline(heading[2]!, `h${i}`)}
        </p>,
      );
      return;
    }
    blocks.push(<p key={i}>{inline(trimmed, `p${i}`)}</p>);
  });
  flush("end");
  return <div className={className}>{blocks}</div>;
}
