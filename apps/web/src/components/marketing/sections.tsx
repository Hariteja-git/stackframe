import Link from "next/link";
import { RELATIONS, RELATION_LABELS, type Relation } from "@stackframe/shared";
import { NODE_META, NODE_ORDER, RELATION_STYLES } from "@/components/canvas/node-meta";
import { Button } from "@/components/ui/button";

const RELATION_MEANING: Record<Relation, string> = {
  calls: "A synchronous request that waits for an answer.",
  reads: "Queries data without changing it.",
  writes: "Inserts, updates or deletes data.",
  publishes: "Emits events and moves on. The line moves, as events do.",
  consumes: "Picks up events from a queue or topic.",
  depends: "Can't work without it, but doesn't call it directly.",
};

function RelationLine({ relation }: { relation: Relation }) {
  const s = RELATION_STYLES[relation];
  const id = `legend-arrow-${relation}`;
  return (
    <svg viewBox="0 0 120 16" className="h-4 w-[120px] shrink-0" aria-hidden>
      <defs>
        <marker id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          {s.openArrow ? (
            <path d="M1 1 L8 5 L1 9" fill="none" stroke={s.color} strokeWidth="1.5" />
          ) : (
            <path d="M0 0 L10 5 L0 10 z" fill={s.color} />
          )}
        </marker>
      </defs>
      <line
        x1="2"
        y1="8"
        x2="112"
        y2="8"
        stroke={s.color}
        strokeWidth={s.width}
        strokeDasharray={s.dash}
        markerEnd={`url(#${id})`}
        className={s.animated ? "edge-animated" : undefined}
      />
    </svg>
  );
}

export function BoardContents() {
  return (
    <section id="board" className="mx-auto grid max-w-[1240px] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="lg:sticky lg:top-10 lg:self-start">
        <h2 className="font-display text-[40px] leading-[1.05] font-semibold tracking-[-0.03em] text-ink sm:text-[48px]">
          Eight kinds of thing, each with its own shape.
        </h2>
        <p className="mt-5 max-w-md text-[16px] leading-relaxed text-graphite">
          A database looks like a database and a queue looks like a queue, so a board reads at a glance. Every node carries the fields that
          matter for its kind: an endpoint&apos;s method and contract, a service&apos;s owner and responsibilities, a decision&apos;s alternatives.
        </p>
      </div>
      <div>
        <ul className="border-t border-ink">
          {NODE_ORDER.map((kind) => {
            const meta = NODE_META[kind];
            const Icon = meta.icon;
            return (
              <li key={kind} className="grid grid-cols-[36px_1fr_auto] items-center gap-4 border-b border-rule py-4">
                <Icon className="size-5 text-ink" strokeWidth={1.75} />
                <div>
                  <p className="text-[16px] font-semibold text-ink">{meta.label}</p>
                  <p className="text-[14px] text-graphite">{meta.hint}</p>
                </div>
                <kbd className="flex size-7 items-center justify-center rounded-[5px] border border-rule-strong bg-surface font-mono text-[12px] text-ink shadow-[0_1px_0_var(--rule-strong)]">
                  {meta.shortcut}
                </kbd>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-[13px] text-pencil">Press the key with your pointer over the canvas to drop one there.</p>

        <h3 className="mt-16 font-display text-[28px] font-semibold tracking-[-0.02em] text-ink">Lines say what they mean.</h3>
        <p className="mt-2 max-w-lg text-[15px] leading-relaxed text-graphite">
          Pick a relationship for each connection, and the line changes. You can tell a read from a write before you read the labels.
        </p>
        <dl className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {RELATIONS.map((r) => (
            <div key={r} className="flex flex-col gap-2">
              <RelationLine relation={r} />
              <dt className="text-[15px] font-semibold text-ink">{RELATION_LABELS[r]}</dt>
              <dd className="text-[14px] leading-snug text-graphite">{RELATION_MEANING[r]}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

const STEPS = [
  {
    title: "Map what exists",
    body: "Start with the services, stores and clients that are running today. Drag lines between them and pick what each one does. Everyone on the board sees changes and cursors as they happen.",
  },
  {
    title: "Discuss it where it lives",
    body: "Comment on the node that's worrying you rather than in a chat thread that loses the context. Mention a teammate, reply in place, and resolve the thread when it's settled.",
  },
  {
    title: "Keep the reasoning",
    body: "Write a decision record with the alternatives you weighed and link it to the nodes it affects. Save a named snapshot before a big change, compare later, and restore if you need to.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="border-y border-rule bg-surface">
      <div className="mx-auto max-w-[1240px] px-5 py-24 sm:px-8">
        <h2 className="max-w-2xl font-display text-[40px] leading-[1.05] font-semibold tracking-[-0.03em] text-ink sm:text-[48px]">
          From the first box to a decision you can defend.
        </h2>
        <ol className="mt-14 grid gap-10 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="border-t-2 border-ink pt-5">
              <span className="font-display text-[15px] font-semibold text-marker-deep">Step {i + 1}</span>
              <h3 className="mt-2 text-[20px] font-semibold text-ink">{step.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-graphite">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const DETAILS = [
  ["Roles that hold", "Owners, admins, editors and viewers, enforced by the server on every request. Private boards stay private even to people who guess the link."],
  ["Read-only links", "Share a board with someone outside the workspace. Turn the link off, and it stops working immediately."],
  ["Export", "PNG and SVG for documents and slides, Mermaid for your README, JSON for everything else."],
  ["Keyboard first", "Add, duplicate, undo, search and fit with single keys. Press ? on any board to see them all."],
];

export function Details() {
  return (
    <section className="mx-auto max-w-[1240px] px-5 py-24 sm:px-8">
      <dl className="grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        {DETAILS.map(([title, body]) => (
          <div key={title}>
            <dt className="text-[16px] font-semibold text-ink">{title}</dt>
            <dd className="mt-2 text-[14.5px] leading-relaxed text-graphite">{body}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function PricingSummary({ headingLevel = 2 }: { headingLevel?: 1 | 2 }) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return (
    <section id="pricing" className="mx-auto max-w-[1240px] px-5 py-24 sm:px-8">
      <div className="grid gap-12 rounded-[16px] border border-ink bg-surface p-8 sm:p-12 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div>
          <Heading className="font-display text-[40px] leading-[1.05] font-semibold tracking-[-0.03em] text-ink sm:text-[48px]">Free while in early access.</Heading>
          <p className="mt-5 max-w-lg text-[16px] leading-relaxed text-graphite">
            Stackframe has no paid plans yet and no billing at all, so there&apos;s nothing to upgrade to and no card to enter. Every workspace
            gets every feature.
          </p>
          <Button asChild size="lg" className="mt-8 h-11 px-5 text-[15px]">
            <Link href="/sign-up">Start a board</Link>
          </Button>
        </div>
        <div>
          <h3 className="text-[15px] font-semibold text-ink">The limits that do exist</h3>
          <ul className="mt-3 divide-y divide-rule border-y border-rule text-[14.5px] text-graphite">
            <li className="py-3">Up to 2,000 nodes and 5,000 connections on a board.</li>
            <li className="py-3">Invitation links expire after 7 days and work only for the email they were made for.</li>
            <li className="py-3">Version history keeps every named snapshot. Nothing is pruned.</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
