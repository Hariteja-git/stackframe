# Testing

| Suite | Tool | Location | Needs |
| --- | --- | --- | --- |
| Shared unit tests | Vitest | `packages/shared/src/*.test.ts` | nothing |
| API unit and integration tests | Vitest + Supertest against the real Nest app | `apps/api/test/` | PostgreSQL at `TEST_DATABASE_URL` |
| Web unit tests | Vitest | `apps/web/src/**/*.test.ts` | nothing |
| End-to-end | Playwright (Chromium; desktop 1440×900 and Pixel 7) | `apps/web/e2e/` | running API and web app in dev-auth mode |

```bash
npm test                # shared + API + web unit/integration
npm run test:e2e        # Playwright; starts `npm run dev` if nothing is listening on :3000
npx playwright test --ui    # from apps/web, interactive
```

## What's covered

- **Shared**: document validation (node data per kind, limits, duplicate IDs, dangling edges), role rules (`canWorkspace`, `canAssignRole`, board role resolution), schemas, Mermaid export.
- **API** (real HTTP through the Nest app and a real database; only identity is substituted, with dev-auth tokens):
  - unauthenticated requests are rejected
  - workspace and board create/list/get
  - roles and membership: invite, accept (email must match), role changes, removal, last-owner protection
  - private board isolation, returning 404 to outsiders
  - comments, replies, mentions and resolve
  - snapshots, diff and restore, with viewer restore forbidden
  - decisions, share links, document validation errors
  - join links: waiting grants nothing, admit/deny, single answer per request, admins only, link rotation, private-board links, foreign board IDs ignored
- **Web unit**: safe redirect handling, mention encoding, free-space placement for new nodes.
- **End-to-end**, by brief workflow:

| # | Workflow | Spec |
| --- | --- | --- |
| 1–3 | sign up, create workspace, create board | `01-onboarding` |
| 4–8 | add service and database, connect, edit properties, save and reload | `02-canvas` |
| — | keyboard shortcuts, undo, duplicate, delete, search, shortcuts dialog | `02-canvas` |
| 9–10 | invite a second member, who joins via the link | `03-collaboration` |
| 11 | realtime collaboration (two browser contexts) | `03-collaboration`; runs when the API reports `realtime: true`, otherwise skipped |
| 12 | comment, reply, resolve | `04-comments` |
| 13–14 | save and restore a snapshot | `05-history` |
| 15 | viewer can't edit (UI read-only, API returns 403) | `06-permissions` |
| 16 | outsider gets 404 for a private board, in the UI and the API | `06-permissions` |
| — | read-only share link on/off, Mermaid and PNG export | `07-sharing-export` |
| — | join link: guest waits, host admits from the board, guest lands on the private board; deny; link off | `09-join-link` |
| — | empty and error states, offline edit then reconnect, decisions, keyboard focus, workspace rename and delete | `08-states` |
| — | phone layouts: no horizontal overflow, navigation sheet, board toolbar | `mobile.spec` |

## Test doubles

The automated suites authenticate with the **dev-auth test double** (`AUTH_MODE=dev`), not Clerk. Liveblocks isn't mocked. With `LIVEBLOCKS_SECRET_KEY` set, the whole suite runs against real Liveblocks rooms, and the realtime test runs. Without it, the app runs in single-user mode and that one test is reported as skipped.

Because the suite signs in with the test double, set `AUTH_MODE=dev` and `NEXT_PUBLIC_AUTH_MODE=dev` before `npm run test:e2e`, even if you normally run with Clerk, then switch back.

## Notes

- E2E runs with one worker, because tests share the dev servers and the per-user rate limits.
- The API test database is truncated before each test file. Its setup refuses databases whose name doesn't end in `_test`.
