# Task brief: K-PRC-018 Use printedLabel and reprintOf in the UI (desktop)

- Module: pricing-labels. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 3 (follow-up of K-PRC-016 and K-PRC-017). Branch: kilo/m4-dynamic-compliance.

## Read first
CLAUDE.md, the K-PRC-016 and K-PRC-017 briefs, `apps/desktop/src/features/pos/printedLabel.ts`, `features/labels/PrintQueue.tsx`, and in `packages/db/src/kilo/queries.ts` `PrintQueueItem.reprintOf` and `printedLabel(ean13, productId): PrintedLabelInfo | null` (async on `kilo.queries`).

## Owned paths
`apps/desktop/src/features/pos/printedLabel.ts` (and its callers' one-line change), `features/labels/`. K-PLT-040 runs in parallel on app/, auth, register, settings, compliance: stay out of those.

## Requirements
- Replace the O(n) `findPrintedLabel` lookup with `kilo.queries.printedLabel(ean, productId)`; map `netGrams` and `priceToPayMicros`. The add-line perf test stays under 300 ms.
- Group « Étiquettes à remplacer » by `reprintOf` from the real `printQueue()` instead of the current heuristic, so the real app groups reprints.
- Tests with the real db (not a stub) for both.

## Acceptance
`pnpm --filter @kilo/desktop test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`, `pnpm e2e --trace off` green (port 4173 free first; stop any server you start). Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat`. Do not push.

## Report
docs/harness/templates/agent-report.md.
