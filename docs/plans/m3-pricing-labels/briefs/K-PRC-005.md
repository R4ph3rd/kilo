# Task brief: K-PRC-005 Prix screen: parcel calculator, rules, review queue, history

- Module: pricing-labels. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 3. Branch: kilo/m3-pricing-labels.

## Goal
The manager prices a product from a parcel in under 10 seconds of user time, edits margin rules, settles the "prix à valider" queue, and sees cost, price and weekly margin history.

## Read first
1. CLAUDE.md
2. docs/modules/pricing-labels.md, docs/specs/mvp-spec.md "Module 3"
3. CONTRACTS of K-PRC-003 in packages/db/src/kilo (price-commands.ts, pricing.ts, queries.ts: `savePriceRule`, `saveApproachRate`, `saveProductLoss`, `acceptProposal`, `adjustProposal`, `ignoreProposal`, `pendingProposals`, `effectiveRule`, `minimumPrice`, `costHistory`, `priceHistory`, `marginByWeek`; errors `below_floor` with `error.data.minimumMicros`, `proposal_closed`)
4. packages/core/src/pricing/ (`computePrice`, `unitCost` for the live calculator)
5. apps/desktop/src/features/pos/PricesScreen.tsx (current Prix screen: manual price, weighed layout, item codes, low stock) and the M2 i18n conventions
Also: docs/modules/design-system.md, docs/design-system/RULES.md, INDEX.md (K-DSY-012 changed `PriceReviewCard`: accept, `onAdjust(micros)`, ignore, `minPrice`, `refused`; `PriceBreakdown`).

## Owned paths
`apps/desktop/src/` (new `features/pricing/` preferred; keep the existing PricesScreen features working, reorganise into tabs or sections if useful).

## Requirements
- Parcel calculator: product, parcel price HT, net quantity, loss (prefilled from the product), approach rate (from the supplier), with the effective rule shown; live cost, computed TTC, rounded TTC and real margin through `PriceBreakdown`; "Valider ce prix" writes it (floor refusal shows the minimum). Minimal inputs; measure the steps in a test (count interactions) and state the user-time estimate in the report.
- Rules editor: store default, category and product rules (target, floor, step 0.05 / 0.10), with validation messages; approach rate per supplier; loss per product.
- "Prix à valider" queue with `PriceReviewCard` per pending proposal: accept, adjust (floor refusal with minimum), ignore (optional reason). A badge with the count in the nav or section header.
- History: cost and price history and weekly real margin per product (DataTable; no chart dependency).
- Manager only (existing role checks). i18n keys in one contiguous block. Design-system components only.

## Acceptance
`pnpm --filter @kilo/desktop test` (calculator reproduces lentils 6,30 € and tomatoes 3,95 €; accept/adjust/ignore; floor refusal shows the minimum; rules save; history renders), `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`, `pnpm e2e --trace off` stays green. Before committing, merge origin/kilo/m3-pricing-labels and check `git show --stat`.

## Escalate if
A component is missing from the design-system index (component request), or a needed query/command is missing (report the exact contract).

## Report
docs/harness/templates/agent-report.md with design-system components used per screen.
