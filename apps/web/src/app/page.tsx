import Link from "next/link";
import { HeroCanvas } from "@/components/marketing/hero-canvas";
import { BoardContents, Details, HowItWorks, PricingSummary } from "@/components/marketing/sections";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <div className="bg-paper">
      <div className="graph-paper-fade">
        <SiteHeader />
        <main>
          <section className="mx-auto max-w-[1240px] px-5 pt-10 pb-20 sm:px-8 lg:pt-16">
            <div className="grid items-end gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
              <h1 className="font-display text-[52px] leading-[0.95] font-semibold tracking-[-0.045em] text-ink sm:text-[76px] lg:text-[104px]">
                Where software takes shape.
              </h1>
              <div className="pb-2">
                <p className="text-[17px] leading-relaxed text-graphite">
                  A shared canvas for software architecture. Map services, databases, APIs and queues with your team, argue about them in
                  place, and keep the decisions behind them.
                </p>
                <div className="mt-6 flex flex-wrap gap-2">
                  <Button asChild size="lg" className="h-11 px-5 text-[15px]">
                    <Link href="/sign-up">Start a board</Link>
                  </Button>
                  <Button asChild size="lg" variant="outline" className="h-11 bg-surface px-5 text-[15px]">
                    <Link href="#how">See how it works</Link>
                  </Button>
                </div>
              </div>
            </div>
            <div className="mt-14">
              <HeroCanvas />
            </div>
          </section>
        </main>
      </div>
      <BoardContents />
      <HowItWorks />
      <Details />
      <PricingSummary />
      <SiteFooter />
    </div>
  );
}
