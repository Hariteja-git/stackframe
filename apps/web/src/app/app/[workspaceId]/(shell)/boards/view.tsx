"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { BoardCard, NewBoardButton } from "@/components/app/boards";
import { PageHeader } from "@/components/app/workspace-shell";
import { EmptyState, ErrorState } from "@/components/common";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useBoards } from "@/lib/queries";
import { useCurrentWorkspace } from "@/lib/use-current-workspace";
import { cn } from "@/lib/utils";

type Sort = "updated" | "name";

export default function BoardsPage() {
  const workspace = useCurrentWorkspace();
  const boards = useBoards(workspace.id);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("updated");

  const q = query.trim().toLowerCase();
  const list = (boards.data ?? [])
    .filter((b) => !q || b.name.toLowerCase().includes(q) || b.description.toLowerCase().includes(q))
    .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : b.updatedAt.localeCompare(a.updatedAt)));

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 lg:py-10">
      <PageHeader title="Boards" description="Every board you can open in this workspace." actions={<NewBoardButton workspace={workspace} />} />
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-pencil" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter boards" aria-label="Filter boards" className="bg-surface pl-8" />
        </div>
        <div className="flex rounded-[6px] border border-rule bg-surface p-0.5 text-[12.5px]" role="group" aria-label="Sort boards">
          {(
            [
              ["updated", "Last edited"],
              ["name", "Name"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              aria-pressed={sort === value}
              onClick={() => setSort(value)}
              className={cn("rounded-[4px] px-2.5 py-1", sort === value ? "bg-ink text-white" : "text-graphite hover:text-ink")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-6">
        {boards.isLoading && <Skeleton className="h-44 max-w-sm" />}
        {boards.error && <ErrorState error={boards.error} onRetry={() => boards.refetch()} />}
        {boards.data && list.length === 0 && (
          <EmptyState title={q ? "No boards match" : "No boards yet"}>
            {q ? `Nothing called “${query.trim()}”. Try another word.` : "Boards you create or are given access to appear here."}
          </EmptyState>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((b) => (
            <BoardCard key={b.id} board={b} workspace={workspace} />
          ))}
        </div>
      </div>
    </div>
  );
}
