# Architecture

## Overview

```
 Browser ──────────────── Next.js web app (apps/web, Vercel)
   │  Clerk session              │  pages, canvas, React Query
   │                             │
   ├── REST + Bearer token ──► NestJS API (apps/api, Node host) ──► PostgreSQL (Prisma)
   │                             │   authorization, validation,
   │                             │   snapshots, comments, decisions
   │                             │
   └── WebSocket ────────────► Liveblocks room  ◄── room tokens + server reads/writes from the API
```

- **apps/web**: Next.js App Router. Marketing pages render on the server. Everything under `/app` sits behind a per-request session check (`src/app/app/layout.tsx`), then renders client components that call the API through React Query (`src/lib/queries.ts`).
- **apps/api**: one NestJS module, with services split by domain: workspaces, boards, comments, decisions, activity, Liveblocks. Every request passes a global `AuthGuard`, then a per-user rate limiter. Bodies are validated with Zod schemas from `packages/shared`.
- **packages/shared**: Zod schemas, the canvas document model, role rules, Mermaid export and API response types. The web app and API both use it, so validation and permission logic exist exactly once.
- **packages/database**: the Prisma schema, migrations and a client factory using the `@prisma/adapter-pg` driver adapter.
- **packages/config**: the shared TypeScript settings for Node packages.

## Authentication

- **Clerk** (production): the browser gets a session from Clerk. The web app sends Clerk's session token to the API as `Authorization: Bearer …`. The API verifies it with `@clerk/backend` (`verifyToken`, `authorizedParties` limited to `WEB_ORIGIN`), then upserts a `UserProfile`, refreshing name and avatar from Clerk at most hourly.
- **Dev auth** (`AUTH_MODE=dev`, a **test double**): an HMAC-signed token in a cookie, issued by `/api/dev-auth` for any name and email. It exists so the app can run and be end-to-end tested without Clerk credentials. Both the web app and API refuse it when `NODE_ENV=production` unless `ALLOW_DEV_AUTH=true`, which is meant only for CI end-to-end runs.
- If `AUTH_MODE=clerk` but Clerk keys are missing, the public pages still work and sign-in explains which variables to set.

## Authorization

All rules live in `packages/shared/src/roles.ts` and are enforced on the server by `AccessService`. Hiding a button in the UI is never what protects anything.

| Workspace role | Can |
| --- | --- |
| Owner | everything, including deleting the workspace and granting ownership |
| Admin | invite, change roles (not owners), remove members; edit every board |
| Editor | create boards, edit boards they can access |
| Viewer | view and comment |

- Board role: owners and admins always edit. The creator edits their own board. An explicit board permission overrides the workspace role. `PRIVATE` boards are invisible to anyone not listed.
- IDs in URLs are untrusted. A board or workspace the caller can't see returns **404**, never 403, so it can't be probed. 403 means "you can see this but not do that".
- **Join links** (`Workspace.joinToken`, 24 random bytes) work like a meeting link with a waiting room. Holding one only lets a signed-in person create a `JoinRequest`; an owner or admin must admit them, choosing the role. Turning the link off clears the token; turning it on issues a new one. A board ID carried in the link is kept only if the board belongs to that workspace; admitting someone from a private board's link also grants them that board. Requesters can see only their own request, and the waiting-room screen polls it every 3 s.
- Share links use 24 random bytes (base64url) and are replaced each time sharing is re-enabled. Invitation tokens are 32 random bytes, stored only as SHA-256 hashes, valid for 7 days, and usable only by the invited email.
- Rate limits are per signed-in user, or per IP on public routes (`RateLimitGuard`, with `@RateLimit` per route and `@SkipRateLimit` for health). Counters are stored in Postgres (`RateLimit` table, `RateLimitStore`) so they hold across serverless instances.
- On Vercel the API runs as one function (`apps/api/api/index.js` → `src/serverless.ts`) that builds the Nest app once per instance; `src/main.ts` is the long-running server entry for local dev and Docker.

## Canvas, persistence and realtime

The board document (`BoardDocument` in `packages/shared/src/canvas.ts`) is React Flow-compatible JSON: `{ version: 1, nodes, edges }`. Every write is validated: per-kind node data, at most 2,000 nodes and 5,000 edges, no duplicate IDs, no dangling edges.

| Copy | Role |
| --- | --- |
| Liveblocks Storage (`flow` key) | The live, collaborative copy when realtime is enabled (`@liveblocks/react-flow`) |
| `Board.document` in PostgreSQL | The durable checkpoint. Clients save it about 1.2 s after changes stop; it seeds new rooms, share links and exports |
| `BoardSnapshot` rows | Named versions |

- **Realtime mode** (`LIVEBLOCKS_SECRET_KEY` set): the API issues room tokens per board (`POST /boards/:id/liveblocks-auth`). Editors get full access; viewers get read plus presence. Before issuing the first token for a room, the API seeds it from the saved board, so clients never write initial storage. Viewers keep selection locally, because Liveblocks applies even selection changes as storage writes. Snapshots read the live room on the server, and restores write it with `mutateFlow`, then broadcast `board.restored`.
- **Single-user mode** (no key): the canvas keeps its own state with local undo/redo and saves straight to the API. The top bar says so.
- Failed saves retry with backoff, and immediately when the browser comes back online. Leaving with unsaved changes asks for confirmation.
- Restoring a snapshot first saves the current state as "Before restoring …", so a restore can always be undone.
- Comments, decisions and activity live in PostgreSQL. In realtime mode, changes are announced to the room so other clients refetch.

## Frontend structure

```
apps/web/src
  app/                 routes (marketing, sign-in/up, /app/…, /invite, /share)
  components/canvas/   editor: nodes, edges, toolbar, inspector, panels, flows, export
  components/app/      workspace shell, boards, activity
  components/marketing landing page sections and live demo canvas
  components/ui/       shadcn/ui components
  lib/                 API client, queries, auth adapters, env
```

Design system: cool "drafting paper" neutrals with one accent, marker yellow, used for selection, focus and the primary action. Bricolage Grotesque for display, IBM Plex Sans for UI, and IBM Plex Mono only for real code values (endpoints, engines). Tokens are in `apps/web/src/app/globals.css`.

## Known limitations

- **No email delivery.** Join links and invitation links are shared by hand. Admins learn about people waiting through in-app notifications and the "waiting" button, which poll every 5 s rather than pushing.
- **Realtime collaboration** is exercised end to end against a real Liveblocks project: the full Playwright suite passes with realtime on, including two-person live editing and a viewer joining a room first. The realtime test skips itself when no key is configured.
- **Clerk sign-in** works with a development instance (email, Google, GitHub via Clerk's shared OAuth credentials), but automated tests use the dev-auth test double, so Clerk flows are checked by hand only.
- In realtime mode, PostgreSQL checkpoints come from connected editors. If every editor's last save failed, the checkpoint can trail the Liveblocks room until someone reopens the board.
- No dark mode, no billing, no SSO beyond what Clerk provides.
- The PNG/SVG export renders what's in the DOM, so very large boards produce very large images.
- `npm audit` reports advisories in transitive dependencies that haven't been triaged.
