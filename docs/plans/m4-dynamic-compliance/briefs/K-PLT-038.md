# Task brief: K-PLT-038 Monthly signed archive and offline verification (server, FISCAL)

- Module: platform. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 2. Branch: kilo/m4-dynamic-compliance.

FISCAL: flag every choice in the report.

## Read first
CLAUDE.md, docs/modules/platform.md, the plan (K-PLT-038 row, decision 3), K-PLT-037 (the audit in packages/core and the server endpoint), K-PLT-041 (`archive.created` event, JET hook), `packages/core/src/devices/signer.ts`, `apps/server/src/` (app.ts, admin routes, repository.ts, postgres-repository.ts, migrate.ts).

## Owned paths
`apps/server/`, `packages/core/` (archive manifest helpers only), `packages/db/` only if the `archive.created` hook needs it. Not `apps/server/package.json`: the orchestrator has build-agent add the `verify-archive` script; you write `apps/server/src/verify-archive.ts` (CLI entry taking a file path, exit 0 when valid, 1 otherwise) and its tests call the exported function.

## Requirements
- When the server ingests a `month.closed` event, it builds the month archive: JSON lines of the store's events of that month (all devices, in chain order) plus a manifest `{ storeId, month, eventCount, counts by type, totals (from the closure), first and last hash per device, createdAt, softwareVersion, signature }`. The server signs the manifest (ECDSA P-256 via WebCrypto, no dependency) with a server key pair kept in PostgreSQL; its public key is included in the manifest and exposed by an endpoint.
- Archives are stored append-only (new table via an additive migration; no update or delete path). Building twice is idempotent.
- Download: admin endpoint listing archives and returning one as a single file (manifest line first, then events).
- `verifyArchive(file)` checks offline: manifest signature, event hashes and chain, counts and totals match, and runs the K-PLT-037 audit over the events. Returns the audit items.
- A tampered archive (event edited, event removed, manifest edited) fails.

## Acceptance
`pnpm --filter @kilo/server test` (with `KILO_TEST_DATABASE_URL`) covering creation at month closure, idempotence, download, verification of a good archive and failure of each tampered case. Plus `pnpm --filter @kilo/core test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. The migration is additive only. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md with the archive format, endpoints and a FISCAL section.

## Addendum (orchestrator, from K-PLT-037)
- Add the JET kind `audit` to `TECH_EVENT_KINDS` (additive; update the payload guard and any exhaustive map in core/db; desktop exhaustive maps, if any break, report instead of editing), and have `auditChain()` append one `tech.event` kind `audit` with detail `ok` or the count of blocking items. Note: auditChain then writes an event; it stays manager-only.
- The audit contract: `auditEvents(events, options)` in `@kilo/core` returns `{ ok, items }`; use it in `verifyArchive`. Server audit route: `GET /admin/stores/:storeId/audit`.
- Archive creation writes the JET entry through `recordArchive(detail)` on the device side if relevant; on the server, record the archive in the archive table (the server does not write store events).

## Fixed HTTP contract (orchestrator; K-PLT-038 builds it, K-PLT-040 consumes it in parallel)
- `GET /v1/stores/:storeId/archives` (device auth, same as `/v1/stores/:storeId/events`): `200 { archives: [{ month: "YYYY-MM", eventCount, createdAt, manifestSignature }] }`.
- `GET /v1/stores/:storeId/archives/:month` (device auth): `200`, `content-type: application/x-ndjson`, `content-disposition: attachment; filename="kilo-<storeId>-<month>.jsonl"`; first line the manifest, then one event per line. `404` if no archive.
- `GET /v1/stores/:storeId/audit` (device auth): same body as the admin audit route `{ storeId, eventCount, ok, items }`.
- `GET /v1/server-key` (no auth): `200 { publicKeyJwk }`.
- Admin equivalents under `/admin/stores/:storeId/archives[/:month]` with the admin token.

