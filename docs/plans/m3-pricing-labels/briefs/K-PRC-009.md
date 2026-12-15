# Task brief: K-PRC-009 Prix and Étiquettes follow-ups

- Module: pricing-labels. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 3b. Branch: kilo/m3-pricing-labels.

## Goal
Wire the K-PRC-008 and K-DSY-013 contracts into the two M3 screens, and send blocked labels straight to the review queue.

## Read first
1. CLAUDE.md, docs/modules/pricing-labels.md
2. apps/desktop/src/features/pricing/ (K-PRC-005) and apps/desktop/src/features/labels/ (K-PRC-006)
3. K-PRC-008: `setManualPrice(productId, priceTtcMicros, opts?: { costMicros?: number })` in packages/db/src/kilo/pos-commands.ts. With `costMicros` the engine floor-checks against the parcel cost (`below_floor` with `data.minimumMicros`) and the snapshot keeps that cost.
4. K-DSY-013 in docs/design-system/INDEX.md, section "Additive API notes (K-DSY-013)": `WeighingLabel.ean13`, `PrintQueueItem.copiesReadOnly` / `onCopiesChange`, `ScaleReadout.actionLabel` (no button when `onAdd` is absent).
Also docs/design-system/RULES.md.

## Owned paths
`apps/desktop/src/`.

## Requirements
1. **Calculator:** pass the computed unit cost as `costMicros` to `setManualPrice`. The `below_floor` refusal shown is the engine's, with its `minimumMicros` (keep the live local hint if useful, but the engine decides).
2. **Weighed labels:** `LabelView` (sheet, preview, history) passes `document.ean13` to `WeighingLabel` unchanged. Remove the `itemCode` slicing and the 999,99 EUR danger banner. `total` stays the document's price to pay.
3. **Queue copies:** `PrintQueueItem` with `copiesReadOnly` (copies come from the job; there is no command to change them).
4. **Shelf weighing:** use `ScaleReadout` with `actionLabel` (« Peser et imprimer » or similar i18n key) instead of the raw `<output>`. Weight passed to `queueWeighedLabel` unchanged (invariant 4); action enabled only on a stable non-zero reading.
5. **Blocked-label link:** opens the Prix screen on the "Prix à valider" tab (a route param, hash such as `#/prices/review`, or initial-tab prop; keep it simple and testable).
- i18n keys in the existing K-PRC-005 / K-PRC-006 blocks. Design-system components only.

## Acceptance
`pnpm --filter @kilo/desktop test` with tests for: the calculator sends `costMicros` and shows the engine's minimum on refusal (a product never received); a weighed label above 999,99 EUR renders with the barcode equal to `document.ean13`; queue copies are read-only; shelf weighing through `ScaleReadout` passes the scale weight unchanged; the blocked link lands on the review tab. Plus `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`, `pnpm e2e --trace off` stays green. Before committing, merge origin/kilo/m3-pricing-labels and check `git show --stat`.

## Report
docs/harness/templates/agent-report.md.
