"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createBoardSchema, createWorkspaceSchema, type WorkspaceSummary, type WorkspaceType } from "@stackframe/shared";
import { Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiRequestError } from "@/lib/api";
import { lastWorkspace } from "@/lib/last-workspace";
import { useCreateBoard, useCreateWorkspace, useMe } from "@/lib/queries";
import { cn } from "@/lib/utils";

const TYPES: { value: WorkspaceType; title: string; hint: string }[] = [
  { value: "PERSONAL", title: "Just me", hint: "Side projects and freelance work" },
  { value: "TEAM", title: "A product team", hint: "A startup or engineering team" },
  { value: "AGENCY", title: "Client work", hint: "Mapping systems for several clients" },
  { value: "EDUCATION", title: "A class or study group", hint: "Courses and student projects" },
];

const BOARD_IDEAS = ["System overview", "Checkout flow", "Data model", "Event pipeline"];

export default function OnboardingPage() {
  const me = useMe();
  const router = useRouter();
  const [workspace, setWorkspace] = useState<WorkspaceSummary | null>(null);
  const firstName = me.data?.user.name.split(" ")[0];
  const hasWorkspaces = (me.data?.workspaces.length ?? 0) > 0;

  return (
    <main className="graph-paper min-h-dvh">
      <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-6 py-10">
        <header className="flex items-center justify-between">
          <Wordmark />
          {hasWorkspaces && (
            <Link href="/app" className="text-[13px] text-graphite hover:text-ink">
              Cancel
            </Link>
          )}
        </header>
        <div className="flex flex-1 flex-col justify-center py-10">
          <p className="mb-3 text-[13px] font-medium text-graphite" aria-live="polite">
            Step {workspace ? 2 : 1} of 2
          </p>
          <AnimatePresence mode="wait" initial={false}>
            {!workspace ? (
              <motion.div key="ws" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.2 }}>
                <WorkspaceStep greeting={firstName} onCreated={setWorkspace} />
              </motion.div>
            ) : (
              <motion.div key="board" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.2 }}>
                <BoardStep
                  workspace={workspace}
                  onDone={(boardId) => router.push(boardId ? `/app/${workspace.id}/boards/${boardId}` : `/app/${workspace.id}`)}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </main>
  );
}

function WorkspaceStep({ greeting, onCreated }: { greeting?: string; onCreated: (w: WorkspaceSummary) => void }) {
  const create = useCreateWorkspace();
  const [name, setName] = useState("");
  const [type, setType] = useState<WorkspaceType>("TEAM");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createWorkspaceSchema.safeParse({ name, type });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form");
      return;
    }
    try {
      const ws = await create.mutateAsync(parsed.data);
      lastWorkspace.set(ws.id);
      onCreated(ws);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Couldn't create the workspace.");
    }
  };

  return (
    <form onSubmit={submit} className="space-y-7">
      <div>
        <h1 className="text-[34px] leading-[1.1] font-semibold tracking-[-0.025em] text-ink">
          {greeting ? `Welcome, ${greeting}.` : "Welcome."} Name your workspace.
        </h1>
        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-graphite">
          A workspace holds your boards and the people who work on them. You can rename it later.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="ws-name">Workspace name</Label>
        <Input
          id="ws-name"
          autoFocus
          value={name}
          maxLength={60}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          placeholder="Acme engineering"
          className="h-11 bg-surface text-[15px]"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "ws-error" : undefined}
        />
        {error && (
          <p id="ws-error" className="text-[13px] text-destructive">
            {error}
          </p>
        )}
      </div>
      <fieldset>
        <legend className="mb-2 text-[14px] font-medium text-ink">Who is it for?</legend>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
          {TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={type === t.value}
              onClick={() => setType(t.value)}
              className={cn(
                "rounded-[8px] border bg-surface px-3.5 py-3 text-left transition-colors",
                type === t.value ? "border-ink shadow-[0_0_0_3px_var(--marker)]" : "border-rule hover:border-rule-strong",
              )}
            >
              <span className="block text-[14px] font-medium text-ink">{t.title}</span>
              <span className="block text-[12.5px] text-graphite">{t.hint}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <Button type="submit" size="lg" className="h-11 px-5 text-[14px]" disabled={create.isPending}>
        {create.isPending ? "Creating…" : "Create workspace"}
      </Button>
    </form>
  );
}

function BoardStep({ workspace, onDone }: { workspace: WorkspaceSummary; onDone: (boardId?: string) => void }) {
  const create = useCreateBoard(workspace.id);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createBoardSchema.safeParse({ name });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form");
      return;
    }
    try {
      const board = await create.mutateAsync(parsed.data);
      onDone(board.id);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Couldn't create the board.");
    }
  };

  return (
    <form onSubmit={submit} className="space-y-7">
      <div>
        <h1 className="text-[34px] leading-[1.1] font-semibold tracking-[-0.025em] text-ink">Now, your first board.</h1>
        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-graphite">
          A board is one architecture: a product, a flow, or a part of the system you&apos;re reasoning about.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="board-name">Board name</Label>
        <Input
          id="board-name"
          autoFocus
          value={name}
          maxLength={80}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          placeholder="System overview"
          className="h-11 bg-surface text-[15px]"
          aria-invalid={Boolean(error)}
        />
        {error && <p className="text-[13px] text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {BOARD_IDEAS.map((idea) => (
            <button
              key={idea}
              type="button"
              onClick={() => setName(idea)}
              className="rounded-[5px] border border-rule bg-surface px-2 py-1 text-[12.5px] text-graphite hover:border-rule-strong hover:text-ink"
            >
              {idea}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-4">
        <Button type="submit" size="lg" className="h-11 px-5 text-[14px]" disabled={create.isPending}>
          {create.isPending ? "Creating…" : "Create board and open it"}
        </Button>
        <button type="button" onClick={() => onDone()} className="text-[13.5px] text-graphite underline-offset-2 hover:text-ink hover:underline">
          Skip for now
        </button>
      </div>
    </form>
  );
}
