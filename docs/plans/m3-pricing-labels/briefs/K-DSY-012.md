# Task brief: K-DSY-012 Label components, queue and review states, TicketLine marker, type tokens

- Module: design-system. Agent: design-system-agent. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 1. Branch: kilo/m3-pricing-labels.

## Goal
Make the existing label and pricing components ready for M3 screens, and close two M2 carry-overs.

## Read first
1. CLAUDE.md
2. docs/modules/design-system.md, docs/design-system/RULES.md, docs/design-system/INDEX.md
3. docs/modules/pricing-labels.md
4. packages/design-system/src/components/{ShelfLabel,WeighingLabel,RepackLabel,PrintQueueItem,PriceReviewCard,PriceBreakdown,TicketLine}/
5. docs/reviews/m2-checkout-round-3.md and docs/plans/m2-checkout.md "Orchestrator decisions during the round 1 fixes" (carry-overs)

## Owned paths
`packages/design-system/`, `docs/design-system/`.

## Requirements
- `ShelfLabel`, `WeighingLabel`, `RepackLabel`: render from props shaped like a label document (field values already computed) plus template options: paper size in mm, font scale, optional logo, visible fields. No hard-coded label size; sizes come from props through tokens/CSS variables. Keep current props working or migrate their stories. Print-friendly CSS (`@media print`).
- `PrintQueueItem`: add a `blocked` state with a reason text (e.g. "Prix à valider") and no print action while blocked.
- `PriceReviewCard`: accept, adjust (amount input) and ignore actions; a floor refusal state that shows the minimum price.
- `TicketLine`: optional `marker?: string` rendered as a small amber Badge with icon (carry-over: "contrôle de stock" marker).
- Replace remaining raw type sizes in `kilo.css` with tokens (carry-over; listed by K-DSY-009: `.kl-line b`, `.kl-line output`, `.kl-scale dt/dd`, `.kl-kv .is-total`, `.kl-tile__name`, `.kl-label*` and others). Visual change should be negligible; note any size without an exact token.
- All visible text overridable through `labels` props (existing convention, French defaults). Stories and tests for each new state; INDEX.md updated.

## Acceptance
`pnpm --filter @kilo/design-system test`, `pnpm --filter @kilo/desktop test` stays green, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`.

## Escalate if
An existing app usage must change (report the exact change for frontend-builder instead of editing apps/).

## Report
docs/harness/templates/agent-report.md with the final prop signatures.
