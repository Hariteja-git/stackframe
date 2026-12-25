# AGENTS.md — full project context

Read this first. It is the single hand-over file for any person or coding agent picking up Stackframe: what the product is, how the code is laid out, the data model, the API, how it runs locally and in production, and the rules the project follows. The other files in `docs/` go deeper on single topics.

---

## 1. The product

**Stackframe — "Where software takes shape."** A collaborative canvas for software architecture. Teams draw services, databases, APIs, queues, external providers and clients, connect them with typed relationships, discuss them in place, record the decisions behind them, and keep a named version history.

Live:

| What | URL |
| --- | --- |
| Website | https://stackframe-web.vercel.app |
| API | https://stackframe-api.vercel.app (`/health` is public) |
| Repository | https://github.com/Hariteja-git/stackframe (public, branch `main`) |

Features that exist and work today:

- **Canvas** (React Flow 12): 8 node kinds, 6 relationship kinds, drag and keyboard creation, multi-select, resize, duplicate, copy/paste, undo/redo, Ctrl+K search, context menus, minimap, inspector panel. Multi-line fields auto-grow (no resize handle, no scrollbar) via `components/ui/auto-textarea.tsx`.
- **Realtime** (Liveblocks 3): shared document, live cursors **with names**, presence avatars, shared selection. Without a Liveblocks key, boards run in a labelled single-user mode that still saves.
- **Workspaces**: create, rename, delete (typed confirmation), switch; roles OWNER / ADMIN / EDITOR / VIEWER.
- **Members page**: member list with **online status** (green dot, "Online now" / "Last active …" / "Offline") and "N members · M online"; change role; remove; non-owners can **Leave**.
- **Inviting**: (a) a meeting-style **join link with a waiting room** — anyone with the link asks to join and an owner/admin admits or denies (from the Members page or live on the board); (b) per-email invitation links (expire in 7 days, token stored only as SHA-256).
- **Boards**: workspace-visible or private, per-person board permissions, revocable read-only share links.
- **Board top bar** has a **Leave** button that saves pending changes and returns to the workspace.
- **Comments** (board and node threads, replies, @mentions → notifications, resolve/reopen), **version history** (named snapshots, diff, restore that first saves current state), **decision records**, **export** (PNG, SVG, Mermaid, JSON), **activity feed**, **notifications**.
- There is **no pricing page** (removed on purpose). There is no billing.

---

## 2. Stack

Next.js 16.5 (App Router, Cache Components) · React 19 · TypeScript strict · Tailwind CSS 4 · shadcn/ui · Motion · React Flow (`@xyflow/react` 12) · Lucide · TanStack Query · NestJS 12 (ESM only) · Zod 4 · Clerk · Prisma 7 (`prisma-client` generator + `@prisma/adapter-pg`) · PostgreSQL 17 · Liveblocks 3 · Vitest · Playwright · Docker (local Postgres) · GitHub Actions · Vercel.

Node **22.12+** (Vercel runs 22.x). npm workspaces. **ESM everywhere.**

---

## 3. Repository layout

```
stackframe/
├─ apps/
│  ├─ web/                     Next.js app (UI)                → Vercel project "stackframe-web"
│  │  ├─ src/app/              routes (see §7)
│  │  ├─ src/components/
│  │  │  ├─ app/               workspace shell, boards list, activity, waiting room, session gate
│  │  │  ├─ canvas/            board editor, React Flow nodes/edges, inspector, panels (comments,
│  │  │  │                     decisions, history), toolbar, top bar, export, Liveblocks room
│  │  │  ├─ marketing/         landing page sections, header, hero canvas
│  │  │  ├─ auth/              sign-in frame, dev sign-in form
│  │  │  └─ ui/                shadcn components (+ auto-textarea)
│  │  ├─ src/lib/              api client, queries.ts (all TanStack Query hooks + keys),
│  │  │                        presence.tsx (heartbeat), auth/ (Clerk + dev session providers), env
│  │  ├─ src/proxy.ts          Next 16 "proxy" (formerly middleware): Clerk middleware only
│  │  ├─ e2e/                  Playwright specs 01–10 + mobile; fixtures.ts
│  │  ├─ AGENTS.md             Next 16 notes (read node_modules/next/dist/docs before Next code)
│  │  └─ vercel.json
│  └─ api/                     NestJS REST API                 → Vercel project "stackframe-api"
│     ├─ src/
│     │  ├─ main.ts            local entry: loads root .env, listens on API_PORT
│     │  ├─ serverless.ts      Vercel entry: caches the Nest app per instance
│     │  ├─ bootstrap.ts       shared app setup (CORS, pipes, filters)
│     │  ├─ app.module.ts      global guards: AuthGuard → RateLimitGuard
│     │  ├─ auth/              AuthGuard, IdentityService (Clerk/dev token → UserProfile)
│     │  ├─ access/            AccessService — THE place access is decided
│     │  ├─ workspaces/        workspaces, members, invitations, presence, join links
│     │  ├─ boards/            boards, document checkpoints, snapshots, share, permissions
│     │  ├─ comments/ decisions/ activity/ liveblocks/ prisma/ config/
│     │  └─ common/            errors, zod pipe, serializers, rate-limit/ (Postgres-backed)
│     ├─ api/index.js          Vercel function file → re-exports dist/serverless.js
│     ├─ test/                 Vitest + supertest integration tests (real Postgres)
│     └─ vercel.json
├─ packages/
│  ├─ shared/                  Zod schemas, canvas document model + validation, role rules,
│  │                           Mermaid export, API response types, dev-token helper
│  ├─ database/                Prisma schema, migrations, createPrismaClient()
│  └─ config/                  shared tsconfig
├─ scripts/
│  ├─ vercel-build.mjs         build script both Vercel projects run
│  └─ check-env.mjs            `npm run env:check` — prints which vars are set, never values
├─ docs/                       ARCHITECTURE, DATABASE, DEPLOYMENT, DEVELOPMENT, TESTING
├─ docker-compose.yml          local Postgres 17 on port 5433
└─ .github/workflows/ci.yml
```

`packages/shared` must be **built** before the apps see changes: `npm run build -w @stackframe/shared`. Same for `packages/database` after a schema change (`npm run db:generate` then `npm run build -w @stackframe/database`).

---

## 4. Architecture in one picture

```
Browser ──► Next.js (stackframe-web) ── server components call API_URL
   │                │
   │  bearer token  │ Clerk session
   ▼                ▼
NestJS API (stackframe-api) ──► Prisma ──► Postgres (Prisma Postgres, Singapore)
   │
   └─► Liveblocks (room auth, server-side edits, room events)
Browser ◄──── Liveblocks websocket (live cursors/document), token issued by the API
```

- **Identity** lives in Clerk. The API verifies the Clerk JWT (`@clerk/backend` `verifyToken`, authorized parties = `WEB_ORIGIN`) and maps `sub` to a local `UserProfile` row (profile cached, refreshed from Clerk at most hourly).
- **Authorization** happens only in the API, through `AccessService` + rules in `packages/shared/src/roles.ts`. The web app uses the same rules only to decide what to render.
- **Canvas data**: Liveblocks Storage is the live copy; `Board.document` (JSON) is the durable checkpoint. Clients save a checkpoint ~1.2 s after edits (`use-checkpoint.ts`, `PUT /boards/:id/document`, increments `documentRevision`). New rooms are seeded from the checkpoint. Room id format: `stackframe:board:<boardId>`. Editors get full room access; viewers get `room:read` + `room:presence:write`.
- **Presence (online status)**: every open, visible app tab sends `POST /me/presence` every 45 s (`lib/presence.tsx`, mounted in `ClientSessionGate`). That sets `lastSeenAt = now`, `onlineUntil = now + 100 s`. Sign-out calls `DELETE /me/presence` (clears `onlineUntil`). Online = `onlineUntil > now`. `/me` refetches every 30 s, members every 20 s.
- **Rate limiting**: custom `RateLimitGuard` (not @nestjs/throttler — that package is CommonJS and breaks the ESM NestJS 12 build on Vercel). Fixed-window counters in the `RateLimit` table via atomic `INSERT … ON CONFLICT`, so all serverless instances share counts. Default 300 req / 60 s per user (or IP) per route; tighter per-route limits via `@RateLimit({ limit, ttl })`; `@SkipRateLimit()` on health. Disabled when `NODE_ENV=test`. Sends `X-RateLimit-*` and `Retry-After`.

---

## 5. Database schema

Source of truth: `packages/database/prisma/schema.prisma`. Migrations (apply in order):

1. `20261224180551_init`
2. `20261225120000_join_links`
3. `20261225180000_rate_limits`
4. `20261225200000_presence`

All ids are `cuid()` strings. Timestamps are `createdAt`/`updatedAt` unless noted.

### Enums

| Enum | Values |
| --- | --- |
| WorkspaceType | PERSONAL, TEAM, AGENCY, EDUCATION |
| WorkspaceRole | OWNER, ADMIN, EDITOR, VIEWER |
| BoardRole | EDITOR, VIEWER |
| BoardVisibility | WORKSPACE, PRIVATE |
| DecisionStatus | PROPOSED, ACCEPTED, SUPERSEDED, REJECTED |
| JoinRequestStatus | PENDING, ADMITTED, DENIED |

### Tables

**UserProfile** — local copy of a Clerk user (no passwords, ever).
`id`, `clerkId` (unique; Clerk user id, or dev-auth subject in tests), `email` (indexed), `name`, `imageUrl?`, `syncedAt` (last Clerk refresh), `lastSeenAt?` (last presence heartbeat), `onlineUntil?` (online while in the future).

**Workspace** — `id`, `name`, `slug` (unique), `type`, `createdById` → UserProfile (Restrict), `joinToken?` (unique; the join link; null = link off; regenerated each time it is turned on).

**WorkspaceMember** — `workspaceId` → Workspace (Cascade), `userId` → UserProfile (Cascade), `role`. Unique (workspaceId, userId). Index userId. *Membership is what grants access; it does not end on sign-out.*

**Invitation** — `workspaceId` (Cascade), `email` (indexed), `role`, `tokenHash` (unique, SHA-256 of the one-time token), `invitedById`, `acceptedById?`, `acceptedAt?`, `revokedAt?`, `expiresAt` (7 days).

**JoinRequest** — waiting-room entry. `workspaceId` (Cascade), `userId` (Cascade), `boardId?` (SetNull; where to send them after admission), `status`, `decidedById?`, `decidedAt?`. Unique (workspaceId, userId). Index (workspaceId, status).

**Board** — `workspaceId` (Cascade), `name`, `description`, `visibility`, `document` (JSON BoardDocument — durable checkpoint), `documentRevision` (int), `nodeCount`, `shareToken?` (unique; read-only share link), `createdById` (Restrict). Index (workspaceId, updatedAt).

**BoardPermission** — per-person override on one board. `boardId` (Cascade), `userId` (Cascade), `role` (BoardRole). Unique (boardId, userId). Deleted when the user leaves the workspace.

**BoardSnapshot** — named version. `boardId` (Cascade), `name`, `description`, `document` (JSON), `nodeCount`, `edgeCount`, `createdById`.

**Comment** — `boardId` (Cascade), `nodeId?` (canvas node id; nodes live inside the document), `body`, `authorId`, `resolvedAt?`, `resolvedById?`. **CommentReply** — `commentId` (Cascade), `body`, `authorId`.

**TechnicalDecision** — `boardId` (Cascade), `title`, `question`, `context`, `alternatives` (text[]), `decision`, `reasoning`, `status`, `linkedNodeIds` (text[]), `createdById`, `decidedAt?`. **DecisionContributor** — composite PK (decisionId, userId).

**Activity** — workspace feed. `workspaceId` (Cascade), `boardId?` (SetNull), `actorId`, `type` (string), `meta` (JSON, names at event time). Types: `workspace.created`, `member.joined`, `member.removed`, `member.role_changed`, `board.created|renamed|updated|deleted|restored`, `snapshot.created|restored`, `comment.created`, `decision.created|updated`.

**Notification** — `userId` (Cascade), `workspaceId?`, `type` (`invitation_accepted`, `join_requested`, `join_admitted`, `mention`, `comment_reply`), `title`, `body`, `href?`, `readAt?`.

**RateLimit** — `key` (PK: `Class.handler:user:<id>` or `…:ip:<ip>`), `hits`, `windowEndsAt` (indexed). Rows older than 1 h are pruned opportunistically.

### Canvas document (JSON in `Board.document`, snapshots, Liveblocks, exports)

Defined in `packages/shared/src/canvas.ts` (Zod, React Flow compatible):

```ts
{ version: 1, nodes: CanvasNode[] /* ≤ 2000 */, edges: CanvasEdge[] /* ≤ 5000 */ }
node: { id, type: NodeKind, position: {x,y}, width?, height?, data }
edge: { id, source, target, sourceHandle?, targetHandle?, type: "relation", data: { relation, label } }
```

Node kinds and their `data`:

| Kind | Fields |
| --- | --- |
| service | name, description, technology, owner, responsibilities[] |
| database | name, engine, tables[], relationships |
| api | method (GET/POST/PUT/PATCH/DELETE), path, request, response |
| queue | name, broker, producer, consumer |
| external | provider, purpose, notes |
| client | name, platform, responsibilities[] |
| decision | title, context, alternatives[], chosen, reasoning, decisionId? |
| note | body (light markdown), references[] |

Relations: `calls`, `reads`, `writes`, `publishes`, `consumes`, `depends`. Validation rejects duplicate node ids and edges pointing at missing nodes. Text limits: short 200, long 10 000, lists 100 × 300.

---

## 6. Permissions (packages/shared/src/roles.ts)

Workspace actions → minimum role: view / members.view = VIEWER; boards.create = EDITOR; rename, invite, changeRole, remove = ADMIN; delete workspace = OWNER.

- Only owners grant/revoke OWNER; admins can't touch owners. A workspace always keeps ≥ 1 owner.
- Anyone except an owner may remove themselves (leave). Owners must transfer ownership first.
- Board role (`resolveBoardRole`): non-members → none. Owners/admins → EDITOR on every board. Creator (non-viewer) → EDITOR. Explicit BoardPermission overrides. PRIVATE boards → creator + explicitly permitted only. Otherwise workspace EDITOR → EDITOR, VIEWER → VIEWER.
- Board actions: view/comment = any role; edit/snapshot/restore = EDITOR; manage (rename, visibility, share, delete, permissions) = board EDITOR and workspace ≥ EDITOR.
- Share links (`/share/:token`) are a separate read-only channel and don't use these rules.
- API status codes: **404** when the caller can't see the resource, **403** when they can see it but can't act, 409 for conflicts (e.g. last owner), 429 rate limited.

---

## 7. Routes

### Web (apps/web/src/app)

| Path | Page |
| --- | --- |
| `/` | landing page |
| `/sign-in`, `/sign-up` | Clerk (or dev sign-in form when AUTH_MODE=dev) |
| `/app` | redirects to last/first workspace or onboarding |
| `/app/onboarding` | create first workspace |
| `/app/[workspaceId]` | overview (recent boards, activity, "N members · M online") |
| `/app/[workspaceId]/boards` | boards list |
| `/app/[workspaceId]/members` | join link, waiting list, invite by email, members, pending invitations |
| `/app/[workspaceId]/settings` | rename / delete workspace |
| `/app/[workspaceId]/boards/[boardId]` | the canvas editor |
| `/invite/[token]` | accept an email invitation |
| `/join/[token]` | join link → waiting room |
| `/share/[token]` | read-only shared board |
| `/api/dev-auth` | route handler for the dev-auth test double only |

Session-reading pages use `export const instant = false` and read request data inside `<Suspense>` (Next 16 Cache Components).

### API (apps/api) — all require a bearer token except where marked public

```
GET    /health                                         public
GET    /me                                             user + workspaces (memberCount, onlineCount, boardCount)
POST   /me/presence      DELETE /me/presence           heartbeat / go offline
POST   /workspaces       GET|PATCH|DELETE /workspaces/:workspaceId
GET    /workspaces/:id/activity
GET    /workspaces/:id/members                         includes online, lastActiveAt
PATCH|DELETE /workspaces/:id/members/:userId           change role / remove or leave
GET|POST /workspaces/:id/invitations   DELETE /workspaces/:id/invitations/:invitationId
GET    /invitations/:token                             public preview
POST   /invitations/accept
GET|PUT /workspaces/:id/join-link
GET    /workspaces/:id/join-requests
POST   /workspaces/:id/join-requests/:requestId/admit | /deny
GET|POST /join/:token                                  GET is public preview; POST asks to join
GET    /join-requests/:requestId                       requester polls their status
GET|POST /workspaces/:id/boards
GET|PATCH|DELETE /boards/:boardId
PUT    /boards/:boardId/document                       checkpoint save
GET|PUT /boards/:boardId/permissions
PUT    /boards/:boardId/share
GET|POST /boards/:boardId/snapshots   GET /boards/:boardId/snapshots/:snapshotId
POST   /boards/:boardId/snapshots/:snapshotId/restore
POST   /boards/:boardId/liveblocks-auth
GET|POST /boards/:boardId/comments   PATCH|DELETE /comments/:commentId   POST /comments/:commentId/replies
GET|POST /boards/:boardId/decisions  PATCH|DELETE /decisions/:decisionId
GET    /notifications    POST /notifications/read
GET    /share/:token                                   public, read-only
```

Request bodies are validated with Zod schemas from `packages/shared/src/schemas.ts`; responses are typed in `packages/shared/src/api-types.ts`. Errors are `{ error: { code, message } }`.

---

## 8. Environment variables

One file: **root `.env`** (template: `.env.example`). Both apps and Prisma read it; the API loads it in `main.ts` with `process.loadEnvFile`. Never commit `.env*` (except `.env.example`). Never put secrets in `NEXT_PUBLIC_*`. `npm run env:check` reports status without printing values.

| Variable | Used by | Notes |
| --- | --- | --- |
| NODE_ENV | both | |
| NEXT_PUBLIC_APP_URL | both | public site URL, used in invite/join/share links |
| NEXT_PUBLIC_API_URL | web (browser) | API URL for the browser |
| API_URL | web (server) | API URL for server components |
| API_PORT | api | local only, default 4000 |
| WEB_ORIGIN | api | comma-separated CORS origins + Clerk authorized parties |
| AUTH_MODE / NEXT_PUBLIC_AUTH_MODE | both | `clerk` (real) or `dev` (test double) — keep both equal |
| NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | web | |
| CLERK_SECRET_KEY | web + api | secret |
| CLERK_JWT_KEY | api | optional PEM for networkless verification |
| NEXT_PUBLIC_CLERK_SIGN_IN_URL / SIGN_UP_URL / *_FALLBACK_REDIRECT_URL | web | `/sign-in`, `/sign-up`, `/app` |
| DATABASE_URL | api, Prisma | direct Postgres URL |
| TEST_DATABASE_URL | api tests | wiped on every run |
| LIVEBLOCKS_SECRET_KEY | api | secret; absent → single-user mode |
| DEV_AUTH_SECRET / ALLOW_DEV_AUTH | both | dev-auth test double only |

**`AUTH_MODE=dev` is a local/test double, not real authentication.** It is refused in production unless `ALLOW_DEV_AUTH=true` (E2E only).

---

## 9. Running locally

Prereqs: Node 22.12+, npm, Docker. Local Postgres: user/password `stackframe`/`stackframe`, port **5433**, databases `stackframe` (dev) and `stackframe_test` (tests).

```bash
npm install
cp .env.example .env        # fill in values
npm run db:up               # Postgres 17 in Docker
npm run db:deploy           # apply migrations
npm run dev                 # builds shared, then API :4000 (node --watch) + web :3000
```

Commands: `npm run typecheck` · `npm run lint` · `npm test` (shared + API integration + web unit) · `npm run test:e2e` (Playwright; starts its own servers when `CI=1`) · `npm run env:check`.

E2E tests sign in through the dev-auth double, so they need `AUTH_MODE=dev` and `NEXT_PUBLIC_AUTH_MODE=dev`. Switch `.env` to `dev`, run them, then switch back to `clerk` and restart `npm run dev`.

Current test counts (all passing): shared 27, API 49, web unit 6, E2E 23.

Schema changes: edit `schema.prisma` → write a migration folder under `prisma/migrations/` (generate SQL with `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` against an up-to-date local DB; `migrate dev` needs an interactive terminal) → `npm run db:deploy` → `npm run db:generate` → build `@stackframe/database`. Add new tables to the TRUNCATE list in `apps/api/test/helpers.ts`. **Never run `prisma migrate reset` against a non-test database.**

---

## 10. Production (Vercel)

Two Vercel projects (team "hari", Hobby plan) built from this one repo. Every push to `main` deploys both automatically through the Vercel GitHub app.

| Project | Root dir | Region | Notes |
| --- | --- | --- | --- |
| stackframe-web | `apps/web` | sin1 (Singapore) | Next.js |
| stackframe-api | `apps/api` | sin1 (Singapore) | whole Nest app as one function (`api/index.js`), all paths rewritten to `/api` |

- Both `vercel.json` files: install `cd ../.. && npm ci`, build `node ../../scripts/vercel-build.mjs <web|api>`, `"regions": ["sin1"]`.
- `vercel-build.mjs api`: builds shared → `prisma generate` → builds database → **`prisma migrate deploy` only when `VERCEL_ENV=production`** → builds API. So merging a migration to `main` applies it to production.
- **Database:** Prisma Postgres (Vercel Marketplace, free plan), resource **`stackframe-singapore`**, region sin1, connected to stackframe-api. It sets `DATABASE_URL`, `DATABASE_URL_POOLED`, `POSTGRES_URL`, `PRISMA_DATABASE_URL`. The API uses `DATABASE_URL` with pool `max: 3`, `idleTimeoutMillis: 5000` on Vercel. Keep functions and database in the same region.
- **API env on Vercel:** AUTH_MODE=clerk, CLERK_SECRET_KEY, LIVEBLOCKS_SECRET_KEY, WEB_ORIGIN=https://stackframe-web.vercel.app, NEXT_PUBLIC_APP_URL, plus the database vars.
- **Web env on Vercel:** AUTH_MODE / NEXT_PUBLIC_AUTH_MODE=clerk, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, NEXT_PUBLIC_APP_URL, NEXT_PUBLIC_API_URL and API_URL=https://stackframe-api.vercel.app.
- Clerk currently uses a **development instance** on the live site (shows a "Development mode" badge). Moving to a Clerk production instance needs a custom domain.
- Vercel's Node loader rejects `require()` of ESM: don't add CommonJS packages that `require` NestJS 12. Verify with `node --no-experimental-require-module apps/api/dist/main.js`.
- Full click-by-click guide: `docs/DEPLOYMENT.md`.

CI (`.github/workflows/ci.yml`): Postgres service → `npm ci` → build shared + database → `db:deploy` → typecheck → lint → `npm test` → Playwright E2E (dev-auth, per-run secret).

---

## 11. Rules for working in this repo

- **Authorization lives in the API.** Hiding a button is never protection. Treat every workspace/board id from the client as untrusted. 404 when the caller can't see it, 403 when they can see but can't act.
- Change validation or permission rules in `packages/shared`, then rebuild it.
- Relative imports in Node packages end in `.js` (NodeNext).
- Next 16 differences: `proxy.ts` instead of middleware; request data inside `<Suspense>`; `export const instant = false` on session-reading pages. Read `node_modules/next/dist/docs` before writing Next code.
- **Design:** tokens in `apps/web/src/app/globals.css`. One accent colour (marker yellow); green `--success` only for status such as "online". Bricolage Grotesque (headings) and IBM Plex Sans; IBM Plex Mono only for code values. No gradients, glassmorphism or emoji icons.
- Every visible control must work — no placeholder buttons, no fake data standing in for real features, no TODO-shaped core functionality.
- Fix type errors, lint errors and failing tests; never suppress or skip them.
- Never invent credentials or commit secrets. Never describe `AUTH_MODE=dev` as real authentication.
- **Git:** commits are authored as `Hariteja-git`. Commit messages and PR text carry **no AI-tool attribution, co-author trailers or mentions of coding assistants**. Screenshots are not committed (`docs/screenshots/` stays local).

---

## 12. Recent history (newest first)

- Members show online status and last activity; `/me` returns `onlineCount`; presence heartbeat + sign-out offline.
- API, web and database moved to Singapore (sin1) for users in India; data copied across, old US database deleted.
- Pricing page, home-page pricing section and pricing links removed.
- Wait for the export menu to close in the E2E export test (Linux CI timing).
- Replaced @nestjs/throttler with the Postgres-backed rate limiter (Vercel ESM fix).
- API loads the root `.env` in code; plain `node --watch` for dev (fixes a Linux crash).
- Initial version: full product, Vercel setup, docs, CI.

Ideas not built yet (only if asked): custom domain + Clerk production instance; email delivery for invitations (links are currently copied and sent by hand); presence shown on board cards.
