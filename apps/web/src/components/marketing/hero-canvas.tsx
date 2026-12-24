"use client";

import { StaticCanvas } from "@/components/canvas/static-canvas";
import { DEMO_BOARD } from "./demo-board";

const TICKS = Array.from({ length: 61 }, (_, i) => i);

/** The real editor canvas, on a drafting sheet with rulers. Changes stay in this tab. */
export function HeroCanvas() {
  return (
    <figure className="relative">
      <div className="relative overflow-hidden rounded-[14px] border border-ink/80 bg-surface shadow-[0_1px_0_var(--rule),0_24px_48px_-28px_rgb(22_24_29/0.35)]">
        {/* top ruler */}
        <div className="flex h-6 items-end border-b border-rule bg-paper pl-6" aria-hidden>
          {TICKS.map((i) => (
            <span key={i} className="relative w-[2%] shrink-0">
              <span className={`absolute bottom-0 left-0 w-px bg-pencil ${i % 5 === 0 ? "h-2.5" : "h-1.5"}`} />
            </span>
          ))}
        </div>
        <div className="flex">
          {/* side ruler */}
          <div className="relative w-6 shrink-0 overflow-hidden border-r border-rule bg-paper" aria-hidden>
            <div className="absolute inset-x-0 top-0">
              {TICKS.slice(0, 28).map((i) => (
                <span key={i} className="relative block h-5">
                  <span className={`absolute top-0 right-0 h-px bg-pencil ${i % 5 === 0 ? "w-2.5" : "w-1.5"}`} />
                </span>
              ))}
            </div>
          </div>
          <div className="relative h-[440px] min-w-0 flex-1 sm:h-[520px]" data-testid="hero-canvas">
            <StaticCanvas document={DEMO_BOARD} mode="play" showControls={false} fitPadding={0.12} ariaLabel="Example architecture board. You can drag the nodes." />
          </div>
        </div>
      </div>
      <figcaption className="mt-3 flex flex-wrap items-baseline justify-between gap-2 text-[13px] text-graphite">
        <span>This is the editor itself, not a screenshot. Drag a node, or pull a line from one node&apos;s edge to another.</span>
        <span className="text-pencil">Nothing here is saved.</span>
      </figcaption>
    </figure>
  );
}
