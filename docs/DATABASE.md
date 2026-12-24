# Database

PostgreSQL through Prisma 7 with the `@prisma/adapter-pg` driver adapter. Production uses **Prisma Postgres**; local development uses PostgreSQL 17 in Docker (`docker-compose.yml`, port 5433).

- Schema: `packages/database/prisma/schema.prisma`
- Migrations: `packages/database/prisma/migrations/` (`20261224180551_init`, `20261225120000_join_links`)
- Generated client: `packages/database/src/generated/`. It isn't committed and is generated on `npm install`.
- Client factory: `packages/database/src/index.ts` (`createPrismaClient(databaseUrl)`)

## Models

| Model | Purpose | Notes |
| --- | --- | --- |
| `UserProfile` | One row per signed-in person | `id` is the Clerk user ID (or `dev_…` in dev auth) |
| `Workspace` | A team or project space | `type`: PERSONAL, TEAM, CLIENT, OPEN_SOURCE, EDUCATION; `joinToken` set while the join link is on |
| `WorkspaceMember` | Membership and role | unique `(workspaceId, userId)`; role OWNER/ADMIN/EDITOR/VIEWER |
| `JoinRequest` | Someone waiting to join through the workspace's join link | unique `(workspaceId, userId)`; status PENDING/ADMITTED/DENIED; optional `boardId` the link pointed at |
| `RateLimit` | API rate-limit counter for one user (or IP) on one route | `key` primary key; `hits` in the current window; `windowEndsAt` (indexed, rows over an hour old are pruned) |
| `Invitation` | Pending link invitation | stores `tokenHash` (SHA-256), email, role, `expiresAt` (7 days) |
| `Board` | One canvas | `document` JSON checkpoint, `visibility` WORKSPACE/PRIVATE, optional `shareToken` |
| `BoardPermission` | Per-person board role | unique `(boardId, userId)`; EDITOR or VIEWER |
| `BoardSnapshot` | Named version | full document copy plus node/edge counts |
| `Comment`, `CommentReply` | Threads on a board or node | `nodeId` optional; `resolvedAt`/`resolvedBy`; mentions stored as user IDs |
| `TechnicalDecision`, `DecisionContributor` | Decision records | `linkedNodeIds` array; status PROPOSED/ACCEPTED/SUPERSEDED/REJECTED |
| `Activity` | Workspace activity feed | `boardId` set to null if the board is deleted |
| `Notification` | Mentions, replies, invitations accepted | per user, `readAt` |

Deleting a workspace cascades to its members, invitations, boards and everything under them. Users can't be deleted while they created a workspace or board (`Restrict`).

## Commands

```bash
npm run db:up        # start local PostgreSQL in Docker
npm run db:deploy    # apply committed migrations (use this in CI and production)
npm run db:migrate   # create and apply a new migration after editing schema.prisma (development only)
npm run db:generate  # regenerate the client
npm run studio -w @stackframe/database   # browse data
```

Integration tests use the database in `TEST_DATABASE_URL`. The test setup applies migrations with `migrate deploy`, then truncates every table before each file. It refuses to run unless the database name ends in `_test`.

## Production (Prisma Postgres)

1. Create a database in the Prisma Data Platform console.
2. Copy its **direct** connection string (`postgres://…@db.prisma.io:5432/…?sslmode=require`) into `DATABASE_URL` on the API host.
3. On Vercel, production deploys of the API apply migrations automatically (`scripts/vercel-build.mjs`); preview deploys never do. Elsewhere, run `npm run db:deploy` once per release, before starting the new API version.
