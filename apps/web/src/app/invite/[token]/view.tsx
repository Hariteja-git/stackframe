"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Wordmark } from "@/components/brand";
import { ErrorState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiRequestError } from "@/lib/api";
import { useSession } from "@/lib/auth/session-context";
import { useAcceptInvitation, useInvitationPreview } from "@/lib/queries";

const ROLE_LABEL = { OWNER: "an owner", ADMIN: "an admin", EDITOR: "an editor", VIEWER: "a viewer" } as const;

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const session = useSession();
  const preview = useInvitationPreview(token);
  const accept = useAcceptInvitation();
  const router = useRouter();
  const here = `/invite/${token}`;

  let body: React.ReactNode;
  if (preview.isLoading || !session.isLoaded) {
    body = <Skeleton className="h-32" />;
  } else if (preview.error) {
    const missing = preview.error instanceof ApiRequestError && preview.error.status === 404;
    body = missing ? (
      <>
        <h1 className="text-[24px] font-semibold text-ink">This invitation doesn&apos;t work</h1>
        <p className="mt-2 text-[14px] text-graphite">The link may be incomplete, or the invitation was revoked. Ask for a new one.</p>
      </>
    ) : (
      <ErrorState error={preview.error} onRetry={() => preview.refetch()} />
    );
  } else if (preview.data) {
    const p = preview.data;
    const closed = p.expired || p.accepted;
    body = (
      <>
        <p className="text-[13px] text-graphite">{p.invitedBy} invited you to</p>
        <h1 className="mt-1 text-[28px] leading-tight font-semibold tracking-[-0.02em] text-ink">{p.workspaceName}</h1>
        <p className="mt-2 text-[14px] text-graphite">
          You&apos;ll join as {ROLE_LABEL[p.role]}. The invitation is for <span className="font-medium text-ink">{p.email}</span>.
        </p>
        {closed ? (
          <p className="mt-5 rounded-[8px] bg-paper-deep px-3 py-2 text-[13.5px] text-ink">
            {p.accepted ? "This invitation has already been used." : "This invitation has expired. Ask for a new one."}
          </p>
        ) : !session.isSignedIn ? (
          <div className="mt-6 flex flex-wrap gap-2">
            <Button asChild>
              <Link href={`/sign-in?redirect_url=${encodeURIComponent(here)}`}>Sign in to accept</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/sign-up?redirect_url=${encodeURIComponent(here)}`}>Create an account</Link>
            </Button>
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {session.user && session.user.email.toLowerCase() !== p.email.toLowerCase() && (
              <p className="rounded-[8px] bg-marker-soft px-3 py-2 text-[13px] text-ink">
                You&apos;re signed in as {session.user.email}. Sign in with {p.email} to accept.
              </p>
            )}
            <Button
              disabled={accept.isPending}
              data-testid="accept-invitation"
              onClick={() => accept.mutate(token, { onSuccess: ({ workspaceId }) => router.replace(`/app/${workspaceId}`) })}
            >
              {accept.isPending ? "Joining…" : `Join ${p.workspaceName}`}
            </Button>
            {accept.error && <p className="text-[13px] text-destructive">{accept.error.message}</p>}
          </div>
        )}
      </>
    );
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
