# Task brief: K-PRC-003 Margin rules, price proposals, review queue, floor, history (db)

- Module: pricing-labels. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 2. Branch: kilo/m3-pricing-labels.

## Goal
The data layer of spec Module 3 "Règles de marge": rules at three levels, proposals created at receiving, a "prix à valider" queue the manager settles, the floor enforced at every save, and the cost and price history with real margin per week.

## Read first
1. CLAUDE.md (invariants 1, 3, 5)
2. docs/modules/pricing-labels.md, docs/specs/mvp-spec.md "Module 3"
3. docs/plans/m3-pricing-labels.md (decisions table: store default 30 % / 20 % / step 0.05; approach rate per supplier default 0; ignore = price.rejected, proposes again on a further change above 3 %)
4. packages/core/src/pricing/ (K-PRC-001 engine: `computePrice`, `unitCost`, `floorPriceTtc`, `resolveRule`, `costChange`, `isPriceAccepted`)
5. packages/db/src/kilo/commands.ts (delivery validation: `supplier_product.price_updated`, `label.queued` with NO_SNAPSHOT), pos-commands.ts (`setManualPrice`), state.ts, queries.ts, settings projection; packages/core/src/events/types.ts and payload.ts

## Owned paths
`packages/db/`, `packages/core/src/events/` and `packages/core/src/types/` (additive event types, payload guards, entity fields).

## Requirements
- Rules: a new event type (e.g. `price_rule.set` with level product | category | store, target id, target and floor margin bps, optional step) with a payload guard; projection of current rules; `queries.effectiveRule(productId)` via `resolveRule`. Store default when nothing is set: 30 % / 20 % / 0.05 EUR. Manager-only command.
- Approach rate per supplier (default 0), stored through the existing settings mechanism or an additive event; document which.
- Proposals at delivery validation: compute the new unit cost from the parcel (price HT, approach rate, net quantity, product loss rate — find where loss lives today, add it additively if missing, default 0) with `unitCost`; when the product has no validated price, or `costChange(previousCost, newCost).propose` is true, write `price.proposed` (cost, computed and rounded TTC with the effective rule, origin `delivery`, delivery id). Never write `price.validated` automatically (the system never applies a price alone).
- Review queue projection: pending proposals (latest per product supersedes older ones), with cost, previous price, proposed price, real margin, floor minimum. Commands: `acceptProposal(id)` → `price.validated` + snapshot; `adjustProposal(id, priceTtc)` → refused with `KiloError('below_floor', { minimumMicros })` under the floor, else validated at that price; `ignoreProposal(id, reason)` → `price.rejected`. `setManualPrice` (M2) applies the same floor check.
- A lot being sold keeps its price until validation: the snapshot in force does not change before `price.validated` (add a test with a proposal pending and a sale in between).
- History: queries for cost and price history per product, and real margin per product per ISO week (from sales and the snapshots in force; Europe/Paris weeks). No new storage beyond events.
- Remove the unused legacy `LabelTemplate` type in packages/core/src/types/entities.ts if nothing uses it (K-PRC-002 introduced `LabelTemplateConfig`).
- Append-only: no event updated or deleted; old events stay valid under the guards.

## Acceptance
`pnpm --filter @kilo/db test` with tests for each point, including the spec lentils and tomatoes as end-to-end cases (delivery → proposal at 6.30 / 3.95 → accept → snapshot); `pnpm --filter @kilo/core test`, `pnpm --filter @kilo/desktop test` (stays green), `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`.

## Out of scope
Print queue and label jobs (K-PRC-004, next), UI.

## Escalate if
The spec is ambiguous about where loss rate or approach costs live in a way that changes values; an existing event must change shape non-additively.

## Report
docs/harness/templates/agent-report.md with CONTRACTS (commands, queries, error codes, new event types).
