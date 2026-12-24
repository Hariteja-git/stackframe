import type { Metadata } from "next";
import { PricingSummary } from "@/components/marketing/sections";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";

export const metadata: Metadata = { title: "Pricing" };

const QUESTIONS = [
  ["Will it always be free?", "We don't know yet. Paid plans don't exist today, and this page will say so plainly when that changes."],
  ["Is there a limit on members or boards?", "No. The limits that do exist are per board, and they're listed above."],
  ["Who can see my boards?", "Members of your workspace, according to their role. Private boards are limited to the people you add, plus workspace owners and admins. Read-only links work only while you leave them on."],
];

export default function PricingPage() {
  return (
    <div className="bg-paper">
      <SiteHeader />
      <main>
        <PricingSummary headingLevel={1} />
        <section className="mx-auto max-w-[1240px] px-5 pb-24 sm:px-8" aria-labelledby="faq">
          <h2 id="faq" className="font-display text-[28px] font-semibold tracking-[-0.02em] text-ink">
            Questions
          </h2>
          <dl className="mt-6 grid gap-8 md:grid-cols-3">
            {QUESTIONS.map(([q, a]) => (
              <div key={q} className="border-t border-ink pt-4">
                <dt className="text-[16px] font-semibold text-ink">{q}</dt>
                <dd className="mt-2 text-[14.5px] leading-relaxed text-graphite">{a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
