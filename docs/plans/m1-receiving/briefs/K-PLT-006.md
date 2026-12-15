# Task brief: K-PLT-006 Sync server, client sync engine, users and PIN sign-in

- Module: platform
- Agent: backend-builder
- Model: sonnet
- Plan: docs/plans/m1-receiving.md, wave 3

## Goal

Events written offline on a register reach the cloud server and the other devices of the store when the network is back, with no loss and no duplicate; the server verifies every device chain. Store users sign in with a PIN and a role.

## Read first

1. CLAUDE.md (invariants 1, 2, 10)
2. docs/modules/platform.md
3. packages/db/src/event-store.ts (`importRemote`, `since`, `verify`) and packages/db/src/kilo/ (from K-PLT-005)
4. apps/server/src/app.ts

## Owned paths

`apps/server/src/**`, `packages/db/src/sync/**` (new), `packages/db/src/users/**` (new), export lines in `packages/db/src/index.ts`, additive event types in `packages/core/src/events/**`.

## Deliverables

Server (`apps/server`, Fastify, no new dependency):
- `ServerEventRepository` interface + `MemoryServerEventRepository` (PostgreSQL adapter is M5). Stores events per store, per device chain; global monotonically increasing `serverSeq` for pull cursors.
- `POST /v1/stores/:storeId/events` body `{deviceId, events[]}` → validates schema (hand-written validator), verifies each event's hash and chain continuity against what the server has for that device (accepting gaps that are later filled; rejecting forks with 409 and the conflicting seq), idempotent on event id, responds `{accepted, duplicates, cursor}`.
- `GET /v1/stores/:storeId/events?after=<serverSeq>&limit=500` → `{events, cursor, more}`.
- `GET /v1/stores/:storeId/verify` → per-device chain verification report.
- Auth: per-device bearer token (`Authorization: Bearer <token>`), tokens configured from env `KILO_DEVICE_TOKENS` (JSON map token → {storeId, deviceId}); a device may only push its own deviceId. 401/403 tests. Body limit 5 MB, rate limiting not required.
- Contract tests with `app.inject`.

Client (`packages/db/src/sync`):
- `SyncEngine({ store, transport, storeId, deviceId, intervalMs })`: push local events not yet acknowledged (cursor persisted as an event-free metadata key via the store's meta API — add `getMeta/setMeta` to EventStore implementations if missing, non-breaking), pull remote events with `importRemote`, exponential backoff with jitter on failure, `status$` observable-like subscribe API (`{state:'synced'|'syncing'|'offline', pending:number, lastSyncAt?}`) for the UI `SyncStatus`. Never blocks local writes (invariant 2).
- `HttpTransport(baseUrl, token, fetch)` and `InProcessTransport(app)` for tests.
- Test: two devices + server in-process; device A offline for a simulated 4 h writing 500 events, device B writing 200; reconnect; both converge to the same event set, zero duplicates, all chains verify on server and clients; also duplicated, delayed and reordered batches.

Users (`packages/db/src/users`):
- `user.created` / `user.pin_changed` events with PIN hashed by PBKDF2-SHA256 (WebCrypto, 100 000 iterations, 16-byte random salt) — never store the PIN; roles manager | cashier | receiver; `signIn(name, pin)` against the projection; first-run bootstrap creates a manager (`ensureBootstrapManager`). Role guard helper `can(role, action)` for: receive, sell, price.validate, register.export, settings.
- Tests incl. wrong PIN, timing-safe compare, role guard table.

## Acceptance criteria

1. `pnpm --filter @kilo/server test`, `pnpm --filter @kilo/server typecheck`, `pnpm --filter @kilo/db test`, `pnpm --filter @kilo/db typecheck` exit 0.
2. `pnpm lint`, prettier check exit 0.

## Escalate if

FISCAL implications (server-side signing), a dependency, or a change to the hash format.

## Report

Commit `K-PLT-006: sync server, sync engine, users` (no push). Agent-report format.
