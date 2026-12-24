"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AppSplash } from "@/components/app/session-gate";
import { ErrorState } from "@/components/common";
import { lastWorkspace } from "@/lib/last-workspace";
import { useMe } from "@/lib/queries";

/** Sends people to their last workspace, or to onboarding if they have none. */
export default function AppIndex() {
  const me = useMe();
  const router = useRouter();
  useEffect(() => {
    if (!me.data) return;
    const { workspaces } = me.data;
    if (!workspaces.length) {
      router.replace("/app/onboarding");
      return;
    }
    const remembered = lastWorkspace.get();
    const target = workspaces.find((w) => w.id === remembered) ?? workspaces[0]!;
    router.replace(`/app/${target.id}`);
  }, [me.data, router]);

  if (me.error) {
    return (
      <div className="mx-auto max-w-md p-10">
        <ErrorState error={me.error} onRetry={() => me.refetch()} />
      </div>
    );
  }
  return <AppSplash />;
}
