"use client";

import { useParams } from "next/navigation";
import type { WorkspaceSummary } from "@stackframe/shared";
import { useMe } from "./queries";

/** The workspace from the URL, as listed for the current user. The shell renders pages only once it exists. */
export function useCurrentWorkspace(): WorkspaceSummary {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const me = useMe();
  const workspace = me.data?.workspaces.find((w) => w.id === workspaceId);
  if (!workspace) throw new Error("useCurrentWorkspace used outside the workspace shell");
  return workspace;
}
