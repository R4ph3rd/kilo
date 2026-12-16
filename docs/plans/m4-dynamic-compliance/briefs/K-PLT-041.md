# Task brief: K-PLT-041 Signed tickets, duplicates, technical events journal (db, FISCAL, NF525)

- Module: platform. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 2. Branch: kilo/m4-dynamic-compliance.

FISCAL: flag every choice in the report.

## Read first
CLAUDE.md, docs/modules/platform.md, the plan (K-PLT-041 row, risk "NF525", decisions 2 and 8), `packages/core/src/fiscal/` (canonical.ts `canonicalTicket`, `canonicalRefund`; totals.ts), `packages/core/src/devices/signer.ts`, the event types (`sale.completed` / `Sale` with optional `grandTotalMicros`, `signature`, `prevSignature`; `sale.refunded` likewise; `ticket.duplicated`; `tech.event` with `TECH_EVENT_KINDS`), and K-PLT-036 in `packages/db/src/kilo/` (closure-commands.ts, `KiloConfig.signer`, `ensureKey`, `lastClosureSignature`, `grandByDevice`, state.ts).

## Owned paths
`packages/db/`, `packages/core/` (fiscal helpers only). K-POS-022 runs in parallel on the grid and `RefundableLine` in packages/db: keep to sale and refund signing, duplicates and the JET.

## Requirements
- **Signed tickets and refunds.** With a signer, every `completeSale` and refund carries `grandTotalMicros` (perpetual net grand total after it), `prevSignature` and `signature` = `signRecord(signer, canonicalTicket|canonicalRefund(...), prev)`. Choose and justify one chain: either a single chain per device across tickets, refunds and closures, or a ticket chain separate from the closure chain; document how the audit walks it. Without a signer (old tests), behaviour is unchanged and the records are unsigned.
- **Receipt data.** A query (or field on the sale view) gives the receipt a short fingerprint of the signature (for example the first 8 characters of a hash of it, documented) and the software version (from `KiloConfig`, default from the package version).
- **Duplicates.** `duplicateReceipt(saleId)` appends `ticket.duplicated { saleId, copyNumber }` (1, 2, …) and returns the copy number; `receiptCopies(saleId)` lists them. Any role allowed to sell.
- **JET.** `tech.event` is appended for: sign-in and sign-out, failed PIN, Z, month and year closure, archive creation (hook for K-PLT-038), exports (registre CSV and others), settings changes (one per `settings.changed`), software version change at start (compare with the last recorded version), and register errors reported by the app (`reportError(kind, detail)`). Chained like every event, never deleted. Query `techJournal({ from?, to?, kind? })`.
- Additive only; old events stay valid.

## Acceptance
`pnpm --filter @kilo/db test` with tests: a ticket and a refund signed and verifiable with the device public key; the grand total on each ticket; a tampered ticket fails verification; duplicates numbered 1, 2; each JET kind recorded once per trigger; a version change recorded once. Plus `pnpm --filter @kilo/core test`, `pnpm --filter @kilo/server test` with `KILO_TEST_DATABASE_URL`, `pnpm --filter @kilo/desktop test` still green, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md with the contract and a FISCAL section.
