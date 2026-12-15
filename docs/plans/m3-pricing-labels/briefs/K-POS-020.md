# Task brief: K-POS-020 Closing screen across midnight, stock-check marker

- Module: pos. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 3. Branch: kilo/m3-pricing-labels.

## Goal
Close two M2 carry-overs in the app.

## Read first
1. CLAUDE.md
2. docs/reviews/m2-checkout-round-3.md (R3-F5) and docs/plans/m2-checkout.md "Orchestrator decisions during the round 1 fixes" (stock-check marker)
3. apps/desktop/src/features/pos/{ClosingScreen.tsx, ReturnsScreen.tsx, SaleScreen.tsx}
4. `TicketLine` `marker` prop (K-DSY-012, docs/design-system/INDEX.md)
Also the design-system docs listed in CLAUDE.md.

## Owned paths
`apps/desktop/src/features/pos/`, `apps/desktop/src/i18n/` (one contiguous block).

## Requirements
- R3-F5: the closing screen recomputes its proposed day, late/future flags and banners when the Europe/Paris date changes while it is open (a timer to the next Paris midnight or a periodic check; no busy loop). Test with fake timers across midnight.
- Lines whose sale line has `stockFlag === 'no_price_snapshot'` show `TicketLine` `marker` "Contrôle de stock" wherever sold lines are displayed with `TicketLine` (Retours refund view, ticket review). If a view uses another component, say so in the report instead of building a local copy.

## Acceptance
`pnpm --filter @kilo/desktop test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m3-pricing-labels and check `git show --stat`.

## Report
docs/harness/templates/agent-report.md
