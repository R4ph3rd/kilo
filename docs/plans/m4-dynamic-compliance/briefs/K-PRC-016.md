# Task brief: K-PRC-016 Labels to replace, outdated label at the till, review card (UI)

- Module: pricing-labels. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 3. Branch: kilo/m4-dynamic-compliance.

## Read first
CLAUDE.md, the plan (K-PRC-016 row, decision 4: charge the current price with a warning), K-PRC-015 contracts (`PrintJob.reprintOf`, `DraftLine` `ean13` on `label_price` / `label_weight`, `SaleLine.labelPriceOutdated`, `printedByEan`), `apps/desktop/src/features/labels/`, `features/pricing/ReviewQueue.tsx`, `features/pos/` label scan path (model.ts, SaleScreen.tsx), K-DSY-014 (`PriceReviewCard.oldPrice` optional, `WeighingLabel` without `itemCode`).

## Owned paths
`apps/desktop/src/` (features/labels, features/pricing, and in features/pos only the label-scan line creation and the line warning). K-POS-023 edits the grid zones in SaleScreen in parallel: keep your SaleScreen change small.

## Requirements
- When a weighed label is scanned, pass the scanned `ean13` on the draft line. A line with `labelPriceOutdated` shows « Étiquette périmée : prix actuel appliqué » (line marker or notice), charged at the current price as computed by db.
- Étiquettes: reprint jobs (`reprintOf`) are grouped as « Étiquettes à remplacer » with the count, and a notice after a price change; printing them works like the queue.
- ReviewQueue: pass `oldPrice` only when there is a current price (no more 0,00 €).
- LabelView: `WeighingLabel` with `ean13` and no `itemCode`.

## Acceptance
`pnpm --filter @kilo/desktop test` with tests for each point, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`, `pnpm e2e --trace off` stays green (check port 4173 is free first; stop any server you start). i18n keys in one contiguous block of your own. Design-system components only (read docs/modules/design-system.md, docs/design-system/RULES.md, INDEX.md). Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md with components used.
