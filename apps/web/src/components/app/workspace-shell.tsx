"use client";

import { Bell, Check, ChevronsUpDown, LayoutGrid, LogOut, Menu, Plus, Settings, SquareStack, UserRound, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import type { WorkspaceSummary } from "@stackframe/shared";
import { BrandMark } from "@/components/brand";
import { EmptyState, ErrorState, timeAgo, UserAvatar } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useSession } from "@/lib/auth/session-context";
import { lastWorkspace } from "@/lib/last-workspace";
import { useGoOffline } from "@/lib/presence";
import { useMarkNotificationsRead, useMe, useNotifications } from "@/lib/queries";
import { cn } from "@/lib/utils";

const ROLE_LABEL = { OWNER: "Owner", ADMIN: "Admin", EDITOR: "Editor", VIEWER: "Viewer" } as const;

function WorkspaceSwitcher({ current, workspaces }: { current: WorkspaceSummary; workspaces: WorkspaceSummary[] }) {
  const router = useRouter();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-left hover:bg-paper-deep"
          data-testid="workspace-switcher"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-[6px] bg-ink font-display text-[14px] font-semibold text-marker">
            {current.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-semibold text-ink">{current.name}</span>
            <span className="block text-[11.5px] text-graphite">{ROLE_LABEL[current.role]}</span>
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-pencil" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="text-[12px] text-graphite">Workspaces</DropdownMenuLabel>
        {workspaces.map((w) => (
          <DropdownMenuItem key={w.id} onSelect={() => router.push(`/app/${w.id}`)}>
            <span className="min-w-0 flex-1 truncate">{w.name}</span>
            {w.id === current.id && <Check className="size-4" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push("/app/onboarding")}>
          <Plus />
          New workspace
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NavLink({ href, icon: Icon, children, exact }: { href: string; icon: typeof LayoutGrid; children: ReactNode; exact?: boolean }) {
  const pathname = usePathname();
  const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-[13.5px] transition-colors",
        active ? "bg-surface font-medium text-ink shadow-[inset_2px_0_0_var(--marker-deep),0_0_0_1px_var(--rule)]" : "text-graphite hover:bg-paper-deep hover:text-ink",
      )}
    >
      <Icon className="size-4" />
      {children}
    </Link>
  );
}

function Notifications() {
  const notifications = useNotifications();
  const markRead = useMarkNotificationsRead();
  const router = useRouter();
  const unread = notifications.data?.unread ?? 0;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="relative text-graphite" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} data-testid="notifications">
          <Bell className="size-4" />
          {unread > 0 && <span className="absolute top-1 right-1 size-2 rounded-full bg-marker-deep ring-2 ring-paper" aria-hidden />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="right" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-rule px-3 py-2">
          <p className="text-[13px] font-semibold text-ink">Notifications</p>
          {unread > 0 && (
            <button className="text-[12px] text-graphite hover:text-ink" onClick={() => markRead.mutate("all")}>
              Mark all read
            </button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {notifications.isLoading && <Skeleton className="m-3 h-14" />}
          {notifications.error && (
            <div className="p-3">
              <ErrorState error={notifications.error} onRetry={() => notifications.refetch()} />
            </div>
          )}
          {notifications.data?.items.length === 0 && (
            <EmptyState title="You're all caught up" className="m-3">
              Mentions, replies and accepted invitations show up here.
            </EmptyState>
          )}
          {notifications.data?.items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                if (!n.read) markRead.mutate([n.id]);
                if (n.href) router.push(n.href);
              }}
              className={cn("block w-full border-b border-rule px-3 py-2.5 text-left last:border-0 hover:bg-paper", !n.read && "bg-marker-soft/50")}
            >
              <p className="text-[13px] font-medium text-ink">{n.title}</p>
              {n.body && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-graphite">{n.body}</p>}
              <p className="mt-1 text-[11.5px] text-pencil">{timeAgo(n.createdAt)}</p>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function AccountMenu() {
  const session = useSession();
  const me = useMe();
  const router = useRouter();
  const queryClient = useQueryClient();
  const goOffline = useGoOffline();
  const user = me.data?.user;
  if (!user) return <Skeleton className="h-8 w-full" />;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="flex min-w-0 flex-1 items-center gap-2 rounded-[6px] px-1.5 py-1 text-left hover:bg-paper-deep" data-testid="account-menu">
          <UserAvatar user={user} size={26} />
          <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{user.name}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-60">
        <DropdownMenuLabel>
          <span className="block truncate text-[13px] text-ink">{user.name}</span>
          <span className="block truncate text-[12px] font-normal text-graphite">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {session.openProfile && (
          <DropdownMenuItem onSelect={() => session.openProfile?.()}>
            <UserRound />
            Profile and security
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={async () => {
            await goOffline();
            await session.signOut();
            queryClient.clear();
            router.replace("/");
          }}
        >
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SidebarBody({ workspace, workspaces }: { workspace: WorkspaceSummary; workspaces: WorkspaceSummary[] }) {
  const base = `/app/${workspace.id}`;
  return (
    <div className="flex h-full flex-col gap-4 px-3 py-3">
      <WorkspaceSwitcher current={workspace} workspaces={workspaces} />
      <nav className="space-y-0.5" aria-label="Workspace">
        <NavLink href={base} icon={LayoutGrid} exact>
          Overview
        </NavLink>
        <NavLink href={`${base}/boards`} icon={SquareStack}>
          Boards
        </NavLink>
        <NavLink href={`${base}/members`} icon={Users}>
          Members
        </NavLink>
        <NavLink href={`${base}/settings`} icon={Settings}>
          Settings
        </NavLink>
      </nav>
      <div className="mt-auto flex items-center gap-1 border-t border-rule pt-3">
        <AccountMenu />
        <Notifications />
      </div>
    </div>
  );
}

export function WorkspaceShell({ workspaceId, children }: { workspaceId: string; children: ReactNode }) {
  const me = useMe();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const workspace = me.data?.workspaces.find((w) => w.id === workspaceId);

  useEffect(() => {
    if (workspace) lastWorkspace.set(workspace.id);
  }, [workspace]);

  // Close the mobile drawer after navigating.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
  }

  if (me.error) {
    return (
      <div className="mx-auto max-w-md p-10">
        <ErrorState error={me.error} onRetry={() => me.refetch()} />
      </div>
    );
  }
  if (me.data && !workspace) return <WorkspaceNotFound />;

  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-dvh border-r border-rule bg-paper lg:block">
        {workspace ? <SidebarBody workspace={workspace} workspaces={me.data!.workspaces} /> : <Skeleton className="m-3 h-10" />}
      </aside>
      <header className="sticky top-0 z-20 flex h-12 items-center gap-2 border-b border-rule bg-paper/95 px-3 backdrop-blur-sm lg:hidden">
        <Button variant="ghost" size="icon-sm" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
          <Menu />
        </Button>
        <BrandMark className="size-5" />
        <span className="truncate text-[14px] font-semibold text-ink">{workspace?.name}</span>
      </header>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 bg-paper p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          {workspace && <SidebarBody workspace={workspace} workspaces={me.data!.workspaces} />}
        </SheetContent>
      </Sheet>
      <main className="min-w-0">{workspace ? children : <PageSkeleton />}</main>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-6 py-10">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-40" />
    </div>
  );
}

function WorkspaceNotFound() {
  return (
    <div className="graph-paper flex min-h-dvh items-center justify-center p-6">
      <div className="max-w-sm rounded-[12px] border border-rule bg-surface p-6">
        <h1 className="text-[22px] font-semibold text-ink">Workspace not found</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-graphite">
          It may have been deleted, or you&apos;re no longer a member. Ask an admin for a new invitation if you need access.
        </p>
        <Button asChild className="mt-4">
          <Link href="/app">Go to my workspaces</Link>
        </Button>
      </div>
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
      <div>
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em] text-ink">{title}</h1>
        {description && <p className="mt-1.5 max-w-xl text-[14px] text-graphite">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
