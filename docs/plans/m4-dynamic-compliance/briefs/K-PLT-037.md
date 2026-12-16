# Task brief: K-PLT-037 Chain audit, local and server (db and server, FISCAL)

- Module: platform. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 2. Branch: kilo/m4-dynamic-compliance.

FISCAL: flag every choice in the report.

## Read first
CLAUDE.md, docs/modules/platform.md, the plan (K-PLT-037 row, risk "NF525", decisions 1, 2, 8), `packages/core/src/fiscal/` (totals.ts, canonical.ts, period.ts), `packages/core/src/devices/signer.ts` (`verifyRecord`, `WebCryptoVerifier`), the K-PLT-036 closure commands and K-PLT-041 signed tickets, refunds and JET in `packages/db/src/kilo/` (read the K-PLT-041 commit message and code to learn which chain it chose), `apps/server/src/verify.ts`, `ingest.ts`, `repository.ts`, `admin.test.ts`.

## Owned paths
`packages/db/`, `apps/server/`, `packages/core/` (pure audit helpers only, with tests).

## Requirements
- A pure audit over a list of events of one store (put the shared rules in `packages/core` so db and server use the same code): returns `{ ok, items: AuditItem[] }`, each item `{ check, severity: 'blocking' | 'warning', deviceId?, eventId?, message }`. Checks:
  - hash chain per device and sequence continuity (no gap, no duplicate, no reorder);
  - unbroken ticket numbering per register;
  - every Z matches the tickets and refunds of its day (totals per VAT rate, counts);
  - month totals equal the sum of their Z, year totals the sum of their months; grand totals carry forward;
  - closure, ticket and refund signatures verify with the registered device key (`device.key_registered`); the signature chain links (`prevSignature`);
  - the JET chain is intact;
  - corrections are traced: refunds point to an existing sale, stock and price corrections are events (an event type that would edit or delete is blocking).
  Unsigned records from before a key was registered are a warning, not blocking (FISCAL choice: justify).
- Local: `auditChain()` on the Kilo db API (manager action), records a `tech.event` of kind audit if that kind exists (else note it).
- Server: an admin endpoint (same auth as the existing admin routes) returning the audit of the store's ingested events.
- Performance: a simulated month (about 30 days × 200 tickets) audits in under 5 s locally.

## Acceptance
`pnpm --filter @kilo/db test && pnpm --filter @kilo/server test` (with `KILO_TEST_DATABASE_URL`, start PostgreSQL with `scripts/dev-postgres.sh` if needed) with tests that tamper with an event, delete one, reorder two, forge a signature and break a Z total, each reported as blocking, and a clean simulated month that passes. Plus `pnpm --filter @kilo/core test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md with the contract (exported types and functions, endpoint) and a FISCAL section.

## Also in this task (from K-POS-023, non-fiscal, small)
`state.gridState.current` breaks a tie on equal `at` by event id, so with a constant clock a later `recomputeGrid` can lose to an earlier grid. Make the latest `grid.computed` in log order win (monotonic tiebreak), with a test.

## Contracts now available from K-PLT-041
Ticket chain per device separate from the closure chain: walk `sale.completed` and `sale.refunded` per device in log order, check `prevSignature` links (first is `''`), verify each with `verifyTicketSignature` / `verifyRefundSignature` (`@kilo/core`), check `grandTotalMicros` = previous + ticket total (or − refund total). Closures: own chain (`lastClosureSignature`), each signs `headHash`. JET: `tech.event` records, `techJournal()`; record the audit through a JET entry if a fitting kind exists.
