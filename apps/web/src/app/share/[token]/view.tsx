"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { BrandMark } from "@/components/brand";
import { StaticCanvas } from "@/components/canvas/static-canvas";
import { ErrorState, formatDate } from "@/components/common";
import { Button } from "@/components/ui/button";
import { ApiRequestError } from "@/lib/api";
import { useSharedBoard } from "@/lib/queries";

export default function SharedBoardPage() {
  const { token } = useParams<{ token: string }>();
  const shared = useSharedBoard(token);

  if (shared.error) {
    const gone = shared.error instanceof ApiRequestError && shared.error.status === 404;
    return (
      <main className="graph-paper flex min-h-dvh items-center justify-center p-6">
        <div className="max-w-sm rounded-[12px] border border-rule bg-surface p-6" data-testid="share-unavailable">
          {gone ? (
            <>
              <h1 className="text-[22px] font-semibold text-ink">This link no longer works</h1>
              <p className="mt-2 text-[14px] leading-relaxed text-graphite">The board&apos;s owner turned off link sharing or created a new link.</p>
            </>
          ) : (
            <ErrorState error={shared.error} onRetry={() => shared.refetch()} />
          )}
          <Button asChild variant="outline" className="mt-4">
            <Link href="/">About Stackframe</Link>
          </Button>
        </div>
      </main>
    );
  }

  return (
    <div className="flex h-dvh flex-col bg-paper">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-rule bg-surface px-3">
        <Link href="/" aria-label="Stackframe home">
          <BrandMark className="size-5" />
        </Link>
        {shared.data ? (
          <div className="min-w-0">
            <h1 className="truncate text-[14px] font-semibold text-ink">{shared.data.name}</h1>
          </div>
        ) : (
          <span className="text-[13px] text-graphite">Loading board…</span>
        )}
        {shared.data && (
          <span className="hidden text-[12px] text-graphite sm:inline">
            {shared.data.workspaceName} · updated {formatDate(shared.data.updatedAt)}
          </span>
        )}
        <span className="ml-auto rounded-[4px] border border-rule px-1.5 py-px text-[11.5px] text-graphite">View only</span>
      </header>
      <main className="relative min-h-0 flex-1" data-testid="shared-canvas">
        {shared.data && <StaticCanvas document={shared.data.document} mode="view" ariaLabel={`${shared.data.name}, read-only`} />}
      </main>
    </div>
  );
}
