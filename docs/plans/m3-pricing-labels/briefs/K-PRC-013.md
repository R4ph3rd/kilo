# Task brief: K-PRC-013 Review round 1 fixes in the UI: F1, F5

- Module: pricing-labels. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, review round 1 fixes. Branch: kilo/m3-pricing-labels.

## Read first
`docs/reviews/m3-pricing-labels-round-1.md` (F1, F5, F11), `apps/desktop/src/app/access.ts`, `features/labels/`, `features/pos/PricesScreen.tsx` (the « Saisie manuelle » tab of Prix).

## Owned paths
`apps/desktop/src/`.

## Requirements
- **F1:** the cashier gets `label.print` in the db (K-PRC-011, in parallel). Make the Étiquettes screen reachable for a cashier through `access.ts` (it already keys on `label.print`; check the nav) and let the cashier print, weigh at the shelf and repack; template save stays manager only. If K-PRC-011 has not merged when you test, stub the role in the test rig and say so.
- **F5:** the « Saisie manuelle » tab shows the minimum price on a `below_floor` refusal (`error.data.minimumMicros`), like the calculator and the review queue.
- **F11 NITs:** replace the literal `'pièce'` in `LabelView` with an i18n key; the review card of a product with no current price shows « aucun » (or similar) instead of 0,00 €.

## Acceptance
`pnpm --filter @kilo/desktop test` with tests: a cashier opens Étiquettes, prints and weighs, but cannot save a template; the manual tab shows « Prix minimal : … » on refusal; the no-price review card. Plus `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m3-pricing-labels and check `git show --stat`.

## Report
docs/harness/templates/agent-report.md.
