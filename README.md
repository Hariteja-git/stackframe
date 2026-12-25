# Stackframe

**Where software takes shape.** A collaborative canvas for software architecture: map services, databases, APIs, queues, external providers and clients; connect them with typed relationships; discuss them in place; record the decisions behind them; and keep a named version history.

New to the code (person or coding agent)? Start with **[AGENTS.md](AGENTS.md)**: the whole project context in one file, including the database schema, API routes, environment and deployment.

## What's in the box

- **Canvas** (React Flow): eight node kinds with their own shapes and fields, six visually distinct relationship types, drag-and-drop and keyboard creation, multi-select, resize, duplicate, copy/paste, undo/redo, search (Ctrl+K), context menus, minimap, zoom/fit, and a property inspector.
- **Realtime** (Liveblocks): shared document, live cursors, presence avatars and shared selections. Rooms are authorized by the API per board and role. Without a Liveblocks key, boards run in a clearly labelled single-user mode that still saves.
- **Workspaces**: create, rename, delete (with typed confirmation), switch, member roles (owner, admin, editor, viewer) and removal, all enforced by the API.
- **Inviting people**: a meeting-style join link with a waiting room (anyone with the link asks to join; an owner or admin admits or denies them, from the Members page or right on the board), plus per-email invitation links.
- **Boards**: workspace-visible or private, per-person board permissions, read-only share links with unguessable tokens that can be revoked.
- **Comments**: board and node threads, replies, @mentions with notifications, resolve and reopen.
- **Version history**: named snapshots, a diff against the current board, and permission-checked restore that first saves the current state.
- **Decision records**: question, context, alternatives, decision, reasoning, status, linked nodes and contributors.
- **Export**: PNG, SVG, Mermaid (download or copy) and JSON.
- **Activity feed and notifications.**

## Stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript (strict) · Tailwind CSS 4 · shadcn/ui · Motion · React Flow 12 · Lucide · NestJS 12 · Zod 4 · Clerk · Prisma 7 with PostgreSQL (Prisma Postgres in production) · Liveblocks 3 · Vitest · Playwright · Docker · GitHub Actions.

## Quick start (local, no external accounts)

Requires Node 22.12+, npm 10+ and Docker.

```bash
npm install
cp .env.example .env          # then edit .env as described below
npm run db:up                  # PostgreSQL 17 in Docker on port 5433
npm run db:deploy              # apply migrations
npm run env:check              # confirms what's set and what's missing
npm run dev                    # API on :4000, web on :3000
```

For a first run without Clerk, set these in `.env`:

```dotenv
AUTH_MODE=dev
NEXT_PUBLIC_AUTH_MODE=dev
DATABASE_URL=postgresql://stackframe:stackframe@localhost:5433/stackframe
DEV_AUTH_SECRET=<any random string of 32+ characters>
```

`AUTH_MODE=dev` is a **test double**: sign-in asks for a name and email with no password. It is refused in production builds. Use Clerk for anything real; see [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#clerk).

## Where to paste credentials

All configuration lives in the **root `.env`** (never committed). `.env.example` lists every variable with comments.

| Service | Variables | Where to get them |
| --- | --- | --- |
| Clerk | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk dashboard → API keys. Enable email, Google and GitHub under User & authentication. |
| Prisma Postgres | `DATABASE_URL` | Prisma Data Platform → your database → Connect → direct connection string (`postgres://…`). |
| Liveblocks | `LIVEBLOCKS_SECRET_KEY` | Liveblocks dashboard → project → API keys → secret key (`sk_…`). |

Then set `AUTH_MODE=clerk` and `NEXT_PUBLIC_AUTH_MODE=clerk`, and restart.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Builds the shared package, then runs the API and web app with reload |
| `npm run build` | Production build of every package |
| `npm run typecheck` / `npm run lint` | Type checks and lint for every workspace |
| `npm test` | Unit and integration tests (the API suite needs `TEST_DATABASE_URL`) |
| `npm run test:e2e` | Playwright end-to-end tests (starts the app if it isn't running) |
| `npm run db:up` / `db:deploy` / `db:migrate` | Start local Postgres, apply migrations, create a new migration |
| `npm run env:check` | Reports missing or malformed environment variables |

## Documentation

- [Architecture](docs/ARCHITECTURE.md): how the pieces fit, persistence and realtime, authorization
- [Database](docs/DATABASE.md): schema, migrations
- [Development](docs/DEVELOPMENT.md): setup, environment, Clerk and Liveblocks
- [Testing](docs/TESTING.md): what is tested and how to run it
- [Deployment](docs/DEPLOYMENT.md): both apps on Vercel from this one repo, plus Prisma Postgres

## Known limitations

See [docs/ARCHITECTURE.md § Known limitations](docs/ARCHITECTURE.md#known-limitations). In short: Stackframe doesn't send email (you share join and invitation links yourself); there's no dark mode; automated tests sign in with a test double rather than Clerk; and there's no billing.
