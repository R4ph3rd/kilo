# Task brief: K-PRC-017 Reprint grouping and printed-label lookup (db)

- Module: pricing-labels. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 3 (escalation from K-PRC-016). Branch: kilo/m4-dynamic-compliance.

## Read first
CLAUDE.md, the plan (K-PRC-015, K-PRC-016 rows, decision 4), `packages/db/src/kilo/queries.ts` (`PrintQueueItem`, `printQueue`), `packages/db/src/kilo/state.ts` (`printedByEan`, `PrintJob.reprintOf`), `packages/db/src/kilo/pos-commands.ts` (current use of `printedByEan`), and on the desktop `apps/desktop/src/features/pos/printedLabel.ts` and `features/labels/PrintQueue.tsx` (read only, to see what the UI needs).

## Owned paths
`packages/db/` only.

## Requirements
- `PrintQueueItem` gains `reprintOf: Id | null` (the source job of a reprint queued after a price change, else null). Additive: no existing field changes.
- New query `printedLabel(ean13: string, productId: Id)` returning the printed label record for that EAN (snapshot id, unit price or price per kg, printed at, and whether its price differs from the current one), or null. It reads `state.printedByEan` in O(1); no scan of the event log. It must agree with what `completeSale` / draft lines compute for `labelPriceOutdated`.
- Tests: a reprint after a price change appears in `printQueue()` with `reprintOf` set; ordinary jobs carry null; `printedLabel` for a known, an outdated and an unknown EAN.

## Acceptance
`pnpm --filter @kilo/db test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. No new event type. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only `packages/db/` files. Commit `K-PRC-017: ...`. Do not push.

## Report
docs/harness/templates/agent-report.md, with the exact exported signatures so the frontend follow-up can switch to them.
