# Task brief: K-PRC-015 Prices up to date everywhere, M3 follow-ups (db)

- Module: pricing-labels. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 1. Branch: kilo/m4-dynamic-compliance.

## Read first
CLAUDE.md, the plan (K-PRC-015 row, decision 4: charge the current price with a warning), docs/reviews/m3-pricing-labels-round-1.md (F8, F9, F10) and round-2.md (R2-F2 to R2-F4), `packages/db/src/kilo/` label-queue.ts, label-commands.ts, price-commands.ts, pos-commands.ts (`label_weight` / `label_price` lines), queries.ts (`marginByWeek`), commands.ts (`fillContainer`), `packages/core/src/pricing/`, `packages/core/src/labels/`.

## Owned paths
`packages/db/`, `packages/core/`. K-PLT-039 edits settings, store and receipt files in parallel: keep away from them.

## Requirements
- On every price validation (accept, adjust, manual), queue reprint jobs for the product's printed weighed and repack labels that are not yet sold. A label is sold when a sale line carries its EAN. Each reprint is a new job at the new price; printed records are never changed (invariant 3).
- A scanned price-embedded label whose EAN is found in the print records is priced at the current price for the printed net weight. The sale line carries `labelPriceOutdated: true` (additive field) when that differs from the embedded price. Without a print record, the current behaviour is unchanged.
- `printLabels` binds a blocked job to the product's validated snapshot at print time when one exists, so a price validated on another device unblocks it.
- F9: `marginByWeek` counts `label_weight` and `label_price` lines through their snapshot cost, and buckets sales and refunds by business day.
- R2-F2: tests pinning the 3 % tolerance edge (+1 and +2 micros), and the pricing vectors also run through `costChangeProposesRounded`. R2-F3: correct the cost in the test comment. R2-F4: `fillContainer` checks the role (receiver or manager).
- Label templates: `logoSrc` limited to 64 KiB, refused with `template_invalid` above.

## Acceptance
`pnpm --filter @kilo/db test && pnpm --filter @kilo/core test` with a test per point, including invariant 3 (the first print record unchanged after reprints). Plus `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md with the changed contracts.
