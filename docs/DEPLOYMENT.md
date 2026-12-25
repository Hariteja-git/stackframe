# Deployment

Stackframe deploys to **Vercel only**, from this one repository, as two Vercel projects:

| Vercel project | Root Directory | What it serves |
| --- | --- | --- |
| `stackframe-web` | `apps/web` | The Next.js site and app |
| `stackframe-api` | `apps/api` | The NestJS API, as one Vercel Function |

Both build from the same commit on every push. Both run in Vercel's Singapore region (`"regions": ["sin1"]` in each `vercel.json`), next to the database, because most users are in South and Southeast Asia. Change both and the database region together; a function far from its database pays that distance on every query. The database is **Prisma Postgres**; sign-in is **Clerk**; realtime is **Liveblocks**. All four have free plans. Vercel's Hobby plan is for personal, non-commercial use; a commercial product needs Vercel Pro.

Nothing in this repository has been deployed yet. Follow these steps in order.

## How the API runs on Vercel

- `apps/api/vercel.json` rewrites every path to one function, `apps/api/api/index.js`, which serves requests with the compiled Nest app (`src/serverless.ts`). The app is built once per instance and reused across requests. `src/main.ts` stays the entry point for local development and Docker.
- The build is `scripts/vercel-build.mjs`: it builds the shared packages, generates the Prisma client, applies database migrations (**production deploys only**, never previews), then compiles the API.
- Rate-limit counters live in Postgres (the `RateLimit` table), so limits hold across the many instances Vercel runs at once.
- On Vercel each instance keeps at most 3 database connections and closes idle ones after 5 seconds, to stay within the database's connection limit.

## 1. Put the code on GitHub

Vercel deploys from a Git repository. Create a repository on GitHub (private is fine) and push this project to it. `.env` is git-ignored and must never be committed; only `.env.example` is.

## 2. Create the database (Prisma Postgres)

1. Sign in at [console.prisma.io](https://console.prisma.io) and create a project with a Postgres database. Pick the same region the functions run in (`sin1`, Singapore, as configured). From the CLI: `vercel integration add prisma/prisma-postgres --meta region=sin1 --billing-plan free`.
2. Copy the **direct connection string**. It starts with `postgres://` and points at `db.prisma.io`. This is `DATABASE_URL`.

You don't need to run migrations yourself: the first production deploy of the API applies them.

## 3. Deploy the API

1. At [vercel.com/new](https://vercel.com/new), import the GitHub repository.
2. Project name: `stackframe-api` (Vercel shows the URL it will get, such as `stackframe-api.vercel.app`; if the name is taken it adds a suffix. Note the real URL).
3. **Root Directory**: `apps/api`. Leave **Framework Preset** as Vercel shows it; `vercel.json` sets it to "Other" and supplies the install and build commands.
4. Environment variables:

| Name | Value |
| --- | --- |
| `DATABASE_URL` | the Prisma Postgres direct connection string |
| `AUTH_MODE` | `clerk` |
| `CLERK_SECRET_KEY` | your Clerk secret key (`sk_…`) |
| `LIVEBLOCKS_SECRET_KEY` | your Liveblocks secret key (`sk_…`) |
| `WEB_ORIGIN` | the web project's URL, e.g. `https://stackframe-web.vercel.app`. Not known yet: put a placeholder like `https://example.com` and fix it in step 5. |
| `NEXT_PUBLIC_APP_URL` | the same web URL (used in invite, join and share links). Placeholder for now. |

5. Deploy. Open `https://<api-url>/health`. You should see `{"status":"ok","authMode":"clerk","realtime":true}`.

## 4. Deploy the web app

1. At [vercel.com/new](https://vercel.com/new), import **the same repository** again.
2. Project name: `stackframe-web`. **Root Directory**: `apps/web`. The preset is Next.js.
3. Environment variables:

| Name | Value |
| --- | --- |
| `AUTH_MODE` | `clerk` |
| `NEXT_PUBLIC_AUTH_MODE` | `clerk` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | your Clerk publishable key (`pk_…`) |
| `CLERK_SECRET_KEY` | your Clerk secret key (mark it **Sensitive**) |
| `NEXT_PUBLIC_APP_URL` | this project's URL, e.g. `https://stackframe-web.vercel.app` |
| `NEXT_PUBLIC_API_URL` | the API URL from step 3 |
| `API_URL` | the API URL from step 3 |

4. Deploy.

`NEXT_PUBLIC_*` values are built into the page when the app is built, so after changing one you must **redeploy** for it to take effect.

## 5. Connect the two

In the **API** project, Settings → Environment Variables, set `WEB_ORIGIN` and `NEXT_PUBLIC_APP_URL` to the web URL (exactly, with `https://` and no trailing slash). Then Deployments → the latest → **Redeploy**.

`WEB_ORIGIN` matters twice: the browser is only allowed to call the API from that origin, and the API only accepts Clerk sign-in tokens issued for it. If it's wrong, every signed-in request fails.

## 6. Sign in

Open the web URL and sign in.

- **Testing with your current Clerk development keys** works on a `vercel.app` address. Clerk shows a small "Development mode" badge, and development instances have usage caps. Fine for trying it out with a few people.
- **A real launch needs a Clerk production instance**, which requires a domain you own (not `vercel.app`). Add the domain to the web project in Vercel, create the production instance in Clerk, add the DNS records Clerk lists, set up your own Google and GitHub OAuth apps (production instances can't use Clerk's shared ones), then replace both Clerk keys in both Vercel projects and redeploy. Update `WEB_ORIGIN` and `NEXT_PUBLIC_APP_URL` to the new domain too.

## Preview deployments

Every branch and pull request also gets preview deployments. Previews don't run migrations. A web preview calling the production API is refused by CORS unless its origin is in `WEB_ORIGIN` (the variable accepts a comma-separated list). For full previews, give the Preview environment its own database and API URL.

## Running the API elsewhere (Docker)

The API still runs as a normal server too:

```bash
docker build -f apps/api/Dockerfile -t stackframe-api .
docker run -p 4000:4000 --env-file api.env stackframe-api
```

Apply migrations with `npm run db:deploy` before starting a new version.

## CI

`.github/workflows/ci.yml` runs type checks, lint, unit and integration tests against a Postgres service container, and Playwright E2E in dev-auth mode on every push and pull request. Vercel's Git integration deploys separately; it doesn't wait for CI unless you turn on that check in Vercel.

## Checklist

- [ ] `AUTH_MODE=clerk` in both projects. Never set `ALLOW_DEV_AUTH` in production.
- [ ] `WEB_ORIGIN` and `NEXT_PUBLIC_APP_URL` on the API equal the web URL exactly.
- [ ] `NEXT_PUBLIC_API_URL` and `API_URL` on the web project equal the API URL.
- [ ] Redeployed after changing any `NEXT_PUBLIC_*` value.
- [ ] `/health` on the API reports `"authMode":"clerk"` and `"realtime":true`.
- [ ] `.env` is not in the repository.
