# Task brief: K-PRC-007 M3 acceptance e2e

- Module: pricing-labels. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 4. Branch: kilo/m3-pricing-labels.

## Goal
One Playwright spec proving the M3 acceptance criteria end to end through the UI.

## Read first
1. CLAUDE.md, docs/plans/m3-pricing-labels.md (goal and K-PRC-007 row), docs/modules/pricing-labels.md
2. apps/desktop/e2e/ (helpers.ts, m1-acceptance.spec.ts, m2-acceptance.spec.ts, pos.spec.ts: sign-in, receiving, nav helpers, bounded 30 s waits)
3. apps/desktop/src/features/pricing/ and apps/desktop/src/features/labels/, and how tests inject the label printer (`devices.labelPrinter`; in e2e the browser adapter calls `window.print()`: stub it in the page, for example `page.addInitScript(() => { window.print = () => { (window as any).__printed = ((window as any).__printed ?? 0) + 1; }; })`).

K-PRC-009 runs in parallel and changes small things in those screens (calculator sends the parcel cost, blocked-label link opens the "Prix à valider" tab, shelf weighing uses `ScaleReadout`). Write selectors on visible text and roles; merge origin/kilo/m3-pricing-labels before committing and re-run so the spec passes against the merged tree.

## Owned paths
`apps/desktop/e2e/` (new `m3-acceptance.spec.ts`, helpers if needed). Do not edit `apps/desktop/src/`; if a selector or test hook is missing, escalate with the exact need.

## Requirements
`apps/desktop/e2e/m3-acceptance.spec.ts` covering:
- (a) price from a parcel through the calculator; count the user steps (choose product, type parcel price, type quantity, validate) and assert the steps' wall time under 10 s;
- (b) a delivery with a cost rise above 3 percent creates a proposal; the manager accepts it in "Prix à valider"; its shelf label is queued, printed with "Tout imprimer"; after a later price change, the printed label's history still shows the first price (frozen snapshot);
- (c) a delivery of a new product queues a blocked label with "Prix à valider"; after the price is validated the label becomes printable and prints with that price;
- (d) a price under the floor is refused with the minimum price shown.
Each test independent (own products or unique names), bounded waits, no sleeps.

## Acceptance
`pnpm e2e --trace off` all green (existing specs included), run twice in a row to check for flakes. Plus `pnpm lint`, `pnpm exec prettier --check .`, `pnpm -r typecheck`. Before committing, merge origin/kilo/m3-pricing-labels and check `git show --stat`.

## Report
docs/harness/templates/agent-report.md with each scenario's timing.
