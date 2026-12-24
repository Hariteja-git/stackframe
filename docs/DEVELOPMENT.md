# Development

## Requirements

- Node.js 22.12 or newer, npm 10 or newer
- Docker (for local PostgreSQL)

## First run

```bash
npm install
cp .env.example .env
npm run db:up
npm run db:deploy
npm run env:check
npm run dev
```

- Web: http://localhost:3000
- API: http://localhost:4000. `GET /health` reports the auth mode and whether realtime is enabled.

`npm run dev` builds `packages/shared` once, then runs the API (`tsc --watch` + `node --watch`) and `next dev`. After changing `packages/shared`, rebuild it with `npm run build -w @stackframe/shared`.

## Environment

Everything is read from the **root `.env`**. The web app loads it through `@next/env` in `next.config.ts`; the API loads it at start-up in `src/main.ts` (skipped when there's no file, as in CI and Docker). Both validate on start-up with Zod and print the missing variable and where to get it.

| Variable | Used by | Required | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | API | yes | PostgreSQL connection string |
| `TEST_DATABASE_URL` | API tests | for `npm test` | must end in `_test`; wiped on every run |
| `AUTH_MODE` / `NEXT_PUBLIC_AUTH_MODE` | both | yes | `clerk` (default) or `dev`; keep the two equal |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | web | clerk mode | public by design |
| `CLERK_SECRET_KEY` | web server, API | clerk mode | **secret**, server only |
| `CLERK_JWT_KEY` | API | optional | PEM public key for networkless token verification |
| `LIVEBLOCKS_SECRET_KEY` | API | optional | **secret**; without it boards run in single-user mode |
| `DEV_AUTH_SECRET` | web server, API | dev mode | 32+ random characters; signs test-double sessions |
| `ALLOW_DEV_AUTH` | both | no | lets dev auth run under `NODE_ENV=production`; for CI only |
| `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL`, `API_URL`, `API_PORT`, `WEB_ORIGIN` | both | no | URLs, port and CORS origin; localhost defaults |

Only `NEXT_PUBLIC_*` values reach the browser, and none of them are secrets. The Liveblocks secret stays on the API; browsers get short-lived room tokens.

## Auth modes

### Dev auth (test double)

`AUTH_MODE=dev` plus `NEXT_PUBLIC_AUTH_MODE=dev` plus `DEV_AUTH_SECRET`. The sign-in page asks for a name and email with no password. Use it to try the product locally and for automated tests. It isn't authentication, and production builds refuse it.

### Clerk

1. Create an application at https://dashboard.clerk.com.
2. Under **User & authentication**, enable Email, Google and GitHub. Development instances provide shared OAuth credentials; production instances need your own Google and GitHub OAuth apps.
3. Copy the publishable and secret keys from **API keys** into `.env`.
4. Set `AUTH_MODE=clerk` and `NEXT_PUBLIC_AUTH_MODE=clerk`, then restart `npm run dev`.
5. In production, add the web app's domain under **Domains**, and set `WEB_ORIGIN` on the API to the same origin (the API checks the token's `azp` against it).

## Liveblocks

1. Create a project at https://liveblocks.io/dashboard.
2. Copy the **secret** key (`sk_…`) into `LIVEBLOCKS_SECRET_KEY`. No public key is needed: the web app authenticates through the API (`POST /boards/:id/liveblocks-auth`).
3. Restart. The board top bar shows presence avatars instead of "Single-user mode".

## Conventions

- ESM everywhere (`"type": "module"`, NodeNext resolution). Relative imports in the API and packages end in `.js`.
- Validation schemas and role rules live in `packages/shared` and are reused by the web app and the API.
- The web app uses Next 16 Cache Components. Anything that reads the session per request sits inside `<Suspense>`, and pages under `/app` declare `export const instant = false`.
- UI components come from shadcn/ui (`apps/web/src/components/ui`). Add new ones with `npx shadcn@latest add <name>` from `apps/web`.
