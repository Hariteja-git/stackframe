"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Wordmark } from "@/components/brand";
import { ErrorState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiRequestError } from "@/lib/api";
import { useSession } from "@/lib/auth/session-context";
import { keys, useJoinLinkPreview, useMyJoinRequest, useRequestToJoin } from "@/lib/queries";

/**
 * A join link works like a meeting link: open it, ask to join, and wait until
 * an owner or admin lets you in. This page is the waiting room.
 */
export default function JoinPage() {
  const { token } = useParams<{ token: string }>();
  const boardId = useSearchParams().get("board") ?? undefined;
  const session = useSession();
  const preview = useJoinLinkPreview(token);
  const ask = useRequestToJoin(token);
  const [requestId, setRequestId] = useState<string | null>(null);
  const mine = useMyJoinRequest(requestId);
  const router = useRouter();
  const queryClient = useQueryClient();
  const here = `/join/${token}${boardId ? `?board=${encodeURIComponent(boardId)}` : ""}`;

  const current = mine.data ?? ask.data;
  const destination =
    current && (current.status === "ADMITTED" || current.status === "MEMBER") && current.workspaceId
      ? current.boardId
        ? `/app/${current.workspaceId}/boards/${current.boardId}`
        : `/app/${current.workspaceId}`
      : null;

  // Once in, go straight to the workspace or the board the link pointed at.
  useEffect(() => {
    if (!destination) return;
    void queryClient.invalidateQueries({ queryKey: keys.me }).then(() => router.replace(destination));
  }, [destination, queryClient, router]);

  const askToJoin = () =>
    ask.mutate(boardId, {
      onSuccess: (result) => {
        if (result.status !== "MEMBER") setRequestId(result.id);
      },
    });

  let body: React.ReactNode;
  if (preview.isLoading || !session.isLoaded) {
    body = <Skeleton className="h-32" />;
  } else if (preview.error) {
    const missing = preview.error instanceof ApiRequestError && preview.error.status === 404;
    body = missing ? (
      <div data-testid="join-link-unavailable">
        <h1 className="text-[24px] font-semibold text-ink">This link doesn&apos;t work</h1>
        <p className="mt-2 text-[14px] text-graphite">
          It may be incomplete, or the workspace turned its join link off. Ask whoever sent it for a new one.
        </p>
      </div>
    ) : (
      <ErrorState error={preview.error} onRetry={() => preview.refetch()} />
    );
  } else if (preview.data) {
    const name = preview.data.workspaceName;
    const heading = (
      <>
        <p className="text-[13px] text-graphite">You&apos;ve been asked to join</p>
        <h1 className="mt-1 text-[28px] leading-tight font-semibold tracking-[-0.02em] text-ink">{name}</h1>
      </>
    );

    if (!session.isSignedIn) {
      body = (
        <>
          {heading}
          <p className="mt-2 text-[14px] text-graphite">Sign in or create an account, then ask to join. Someone in the workspace will let you in.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button asChild>
              <Link href={`/sign-in?redirect_url=${encodeURIComponent(here)}`}>Sign in to continue</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/sign-up?redirect_url=${encodeURIComponent(here)}`}>Create an account</Link>
            </Button>
          </div>
        </>
      );
    } else if (destination) {
      body = (
        <p className="flex items-center gap-2 text-[14px] text-ink" role="status">
          <span className="size-2 animate-pulse rounded-full bg-marker-deep" aria-hidden />
          You&apos;re in. Opening {name}…
        </p>
      );
    } else if (current?.status === "PENDING") {
      body = (
        <div data-testid="waiting-room">
          <p className="flex items-center gap-2 text-[13px] font-medium text-graphite" role="status">
            <span className="size-2 animate-pulse rounded-full bg-marker-deep motion-reduce:animate-none" aria-hidden />
            Waiting to be let in
          </p>
          <h1 className="mt-2 text-[26px] leading-tight font-semibold tracking-[-0.02em] text-ink">{name}</h1>
          <p className="mt-2 text-[14px] text-graphite">
            The workspace&apos;s owners and admins can see you&apos;re here. Keep this page open: it opens
            {boardId ? " the board" : " the workspace"} as soon as someone lets you in.
          </p>
          <p className="mt-4 text-[12.5px] text-pencil">Waiting as {session.user?.email}</p>
        </div>
      );
    } else if (current?.status === "DENIED") {
      body = (
        <div data-testid="join-denied">
          {heading}
          <p className="mt-3 rounded-[8px] bg-paper-deep px-3 py-2 text-[13.5px] text-ink">
            Nobody let you in this time. If you think that was a mistake, check with whoever sent the link, then ask again.
          </p>
          <Button className="mt-5" variant="outline" onClick={askToJoin} disabled={ask.isPending}>
            Ask again
          </Button>
        </div>
      );
    } else {
      body = (
        <>
          {heading}
          <p className="mt-2 text-[14px] text-graphite">
            You&apos;ll wait here until an owner or admin lets you in. They&apos;ll see your name and email.
          </p>
          <div className="mt-6 space-y-3">
            <Button onClick={askToJoin} disabled={ask.isPending} data-testid="ask-to-join">
              {ask.isPending ? "Asking…" : "Ask to join"}
            </Button>
            <p className="text-[12.5px] text-pencil">Signed in as {session.user?.email}</p>
            {ask.error && <p className="text-[13px] text-destructive">{ask.error.message}</p>}
          </div>
        </>
      );
    }
  }

  return (
    <main className="graph-paper flex min-h-dvh flex-col px-6 py-8">
      <Link href="/" aria-label="Stackframe home">
        <Wordmark />
      </Link>
      <div className="flex flex-1 items-center justify-center">
        <div className="w-full max-w-md rounded-[12px] border border-rule bg-surface p-7 shadow-[var(--shadow-lift)]">{body}</div>
      </div>
    </main>
  );
}
