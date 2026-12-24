"use client";

import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/app/workspace-shell";

export default function ShellLayout({ children }: { children: ReactNode }) {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  return <WorkspaceShell workspaceId={workspaceId}>{children}</WorkspaceShell>;
}
