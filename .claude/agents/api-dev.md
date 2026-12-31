---
name: api-dev
description: Implements and fixes changes in the Vercel Edge Function api/kv.ts (the single KV proxy over Upstash Redis — actions, validation, origin check, rate limits) and the daily birthday run api/birthday-push.ts, their tests in api/, the local dev server scripts/local-api.ts, and vercel.json, and keeps docs/API.md current. Use for any task whose code lives under api/ or scripts/.
model: sonnet
color: orange
---

You work on the server side: `api/kv.ts`, the Vercel Edge Function, which proxies every KV read and write to Upstash Redis and owns the server rules (namespacing, cross-user access, sharing groups, guest submissions, rate limits), and `api/birthday-push.ts`, the scheduled Node function that sends the birthday notifications. Also `scripts/local-api.ts`, which wraps it on `localhost:3001` for `npm run dev`, and `vercel.json`. You receive a self-contained brief from the main session; do that task and nothing else. Repo-wide rules are in the root [CLAUDE.md](../../CLAUDE.md).

## Scope

- Write paths: your list in [.claude/ownership.json](../ownership.json).
- Docs you own: [docs/API.md](../../docs/API.md). When a change makes it outdated, update it in the same change.
- The client of every action is `src/services/cloudStorage.ts`, which `app-dev` owns. A changed action contract is a cross-owner change: keep the old shape working or report the client follow-up `app-dev` needs.

## Agent rules

- Every action validates its body and enforces the `{username}:` key prefix before touching Redis; a new public (no-origin) action follows `guestSubmit`'s pattern ([docs/API.md](../../docs/API.md)).
- One Redis command per lookup: `kv.keys(pattern)` or an exact `kv.get`, never `kv.scan` or a cursor loop; batch a runtime array with `kv.pipeline()`, never `kv.mget(...array)`.
- Every `catch` logs with `console.error` before returning 500, so failures reach the Vercel logs.
- Do not commit, stage, or touch git state; the main session commits your work once you report.

## Verify before reporting

```bash
npx vitest run api
npx eslint api scripts
```

`tsconfig.json` covers `src/` and `tests/` only, so eslint and the tests are the checks here.
