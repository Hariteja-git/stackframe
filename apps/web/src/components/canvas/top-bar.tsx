"use client";

import { ChevronLeft, CircleAlert, CloudOff, Download, GitFork, History, Keyboard, LogOut, MessageSquare, Share2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { BoardDetail } from "@stackframe/shared";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { UserAvatar } from "@/components/common";
import { BrandMark } from "@/components/brand";
import { BoardWaitingRoom } from "@/components/app/waiting-room";
import { cn } from "@/lib/utils";
import type { FlowStatus } from "./board-flow";
import type { Collaborator } from "./use-live-collab";
import type { SaveState } from "./use-checkpoint";

export type PanelId = "inspect" | "comments" | "decisions" | "history";

function SaveIndicator({ state, status, readOnly }: { state: SaveState; status: FlowStatus; readOnly: boolean }) {
  if (status === "reconnecting" || status === "disconnected") {
    return (
      <span className="flex items-center gap-1.5 text-[12px] text-[#8a4b00]" role="status">
        <CloudOff className="size-3.5" />
        {status === "reconnecting" ? "Reconnecting…" : "Offline"}
      </span>
    );
  }
  if (readOnly) return <span className="rounded-[4px] border border-rule px-1.5 py-px text-[11.5px] text-graphite">View only</span>;
  const text: Record<SaveState, string> = { saved: "Saved", pending: "Unsaved changes", saving: "Saving…", error: "Couldn't save, retrying…" };
  return (
    <span className={cn("flex items-center gap-1.5 text-[12px]", state === "error" ? "text-destructive" : "text-graphite")} role="status" data-testid="save-state">
      {state === "error" && <CircleAlert className="size-3.5" />}
      {text[state]}
    </span>
  );
}

function BoardTitle({ name, canRename, onRename }: { name: string; canRename: boolean; onRename: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  if (!canRename) return <h1 className="truncate font-sans text-[14px] font-semibold text-ink">{name}</h1>;
  if (editing) {
    const commit = () => {
      setEditing(false);
      const next = draft.trim();
      if (next && next !== name) onRename(next);
      else setDraft(name);
    };
    return (
      <input
        autoFocus
        value={draft}
        maxLength={80}
        aria-label="Board name"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setDraft(name);
            setEditing(false);
          }
        }}
        className="h-7 w-56 rounded-[5px] border border-ink bg-surface px-1.5 text-[14px] font-semibold text-ink outline-none"
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => {
        setDraft(name);
        setEditing(true);
      }}
      className="truncate rounded-[5px] px-1.5 py-0.5 text-left font-sans text-[14px] font-semibold text-ink hover:bg-paper-deep"
      title="Rename board"
    >
      {name}
    </button>
  );
}

function PanelButton({
  id,
  active,
  onToggle,
  label,
  icon: Icon,
  count,
}: {
  id: PanelId;
  active: boolean;
  onToggle: (id: PanelId) => void;
  label: string;
  icon: typeof History;
  count?: number;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={active}
          onClick={() => onToggle(id)}
          className={cn("relative h-8 gap-1.5 px-2 text-graphite", active && "bg-paper-deep text-ink")}
          data-testid={`panel-${id}`}
        >
          <Icon className="size-4" />
          <span className="hidden xl:inline">{label}</span>
          {count ? <span className="rounded-full bg-marker px-1.5 text-[10.5px] leading-4 font-semibold text-ink">{count}</span> : null}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function TopBar({
  board,
  canManage,
  onRename,
  saveState,
  status,
  collaborators,
  panel,
  onPanel,
  openComments,
  onShare,
  onShortcuts,
  onExport,
  onLeave,
  leaving,
}: {
  board: BoardDetail;
  canManage: boolean;
  onRename: (name: string) => void;
  saveState: SaveState;
  status: FlowStatus;
  collaborators: Collaborator[] | null;
  panel: PanelId | null;
  onPanel: (id: PanelId) => void;
  openComments: number;
  onShare: () => void;
  onShortcuts: () => void;
  onExport: (kind: "png" | "svg" | "mermaid" | "mermaid-copy" | "json") => void;
  /** Saves pending changes, then goes to the workspace page. */
  onLeave: () => void;
  leaving: boolean;
}) {
  const readOnly = board.role !== "EDITOR";
  return (
    <header className="relative z-10 flex h-12 shrink-0 items-center gap-3 border-b border-rule bg-surface px-2.5">
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            href={`/app/${board.workspaceId}`}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // let "open in new tab" work
              e.preventDefault();
              onLeave();
            }}
            className="flex h-8 items-center gap-1 rounded-[6px] pr-1.5 pl-1 text-graphite hover:bg-paper-deep hover:text-ink"
            aria-label={`Back to ${board.workspace.name}`}
          >
            <ChevronLeft className="size-4" />
            <BrandMark className="size-5" />
          </Link>
        </TooltipTrigger>
        <TooltipContent>Back to {board.workspace.name}</TooltipContent>
      </Tooltip>
      <div className="flex min-w-0 flex-1 items-center gap-1.5 md:flex-initial">
        <Link
          href={`/app/${board.workspaceId}`}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            onLeave();
          }}
          className="hidden truncate text-[13px] text-graphite hover:text-ink md:block"
        >
          {board.workspace.name}
        </Link>
        <span className="hidden text-pencil md:block" aria-hidden>
          /
        </span>
        <BoardTitle name={board.name} canRename={canManage} onRename={onRename} />
      </div>
      {/* On phones only problems are shown, to leave room for the board name. */}
      <div className={cn("shrink-0", saveState === "saved" && (status === "local" || status === "connected") && "hidden sm:block")}>
        <SaveIndicator state={saveState} status={status} readOnly={readOnly} />
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1">
        <BoardWaitingRoom workspaceId={board.workspaceId} />
        {collaborators ? (
          <div className="mr-2 flex items-center -space-x-1.5" aria-label={`${collaborators.length} people on this board`} data-testid="presence">
            {collaborators.slice(0, 5).map((c) => (
              <Tooltip key={c.connectionId}>
                <TooltipTrigger asChild>
                  <span>
                    <UserAvatar user={{ id: c.id, name: c.name, imageUrl: c.avatar ?? null, color: c.color }} size={26} ring={c.color} />
                  </span>
                </TooltipTrigger>
                <TooltipContent>{c.isSelf ? `${c.name} (you)` : c.name}</TooltipContent>
              </Tooltip>
            ))}
            {collaborators.length > 5 && <span className="pl-3 text-[12px] text-graphite">+{collaborators.length - 5}</span>}
          </div>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="mr-2 hidden rounded-[4px] border border-dashed border-rule-strong px-1.5 py-px text-[11.5px] text-graphite lg:inline" data-testid="single-user-mode">
                Single-user mode
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              Realtime collaboration is off because this server has no Liveblocks key. Your changes are saved; others see them after reloading.
            </TooltipContent>
          </Tooltip>
        )}
        <PanelButton id="comments" label="Comments" icon={MessageSquare} active={panel === "comments"} onToggle={onPanel} count={openComments} />
        <PanelButton id="decisions" label="Decisions" icon={GitFork} active={panel === "decisions"} onToggle={onPanel} />
        <PanelButton id="history" label="History" icon={History} active={panel === "history"} onToggle={onPanel} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-graphite" data-testid="export-menu">
              <Download className="size-4" />
              <span className="hidden xl:inline">Export</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="text-[12px] text-graphite">Image</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => onExport("png")}>PNG (2× resolution)</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onExport("svg")}>SVG</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-[12px] text-graphite">Diagram as code</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => onExport("mermaid")}>Download Mermaid (.mmd)</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onExport("mermaid-copy")}>Copy Mermaid</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onExport("json")}>Stackframe JSON</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="hidden text-graphite md:inline-flex" onClick={onShortcuts} aria-label="Keyboard shortcuts">
              <Keyboard className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Keyboard shortcuts (?)</TooltipContent>
        </Tooltip>
        <Button size="sm" className="ml-1 h-8" onClick={onShare} data-testid="share-button" aria-label="Share">
          <Share2 />
          <span className="hidden sm:inline">Share</span>
        </Button>
        <span className="mx-1.5 hidden h-5 w-px bg-rule sm:block" aria-hidden />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-ink hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive"
              onClick={onLeave}
              disabled={leaving}
              aria-label="Leave board"
              data-testid="leave-board"
            >
              <LogOut />
              <span className="hidden sm:inline">{leaving ? "Leaving…" : "Leave"}</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Save and go back to {board.workspace.name}</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
