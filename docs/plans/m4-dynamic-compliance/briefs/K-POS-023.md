# Task brief: K-POS-023 Dynamic zone on the till, stock rules, Retours marker (UI)

- Module: pos. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 3. Branch: kilo/m4-dynamic-compliance.

## Read first
CLAUDE.md (invariants 7, 8; budget: add a line under 300 ms), docs/modules/pos.md, spec "Module 2 : caisse dynamique", `apps/desktop/src/features/pos/` (SaleScreen.tsx with the `frozen` order and the `dynamic-slot` placeholder, ReturnsScreen, model.ts), K-POS-022 contracts in `packages/db/src/kilo/grid.ts` and queries (`currentGrid`, `recomputeGrid(trigger)`, `needsNightlyRecompute`, `stockFlags`, `RefundableLine.stockFlag`), K-DSY-014 (`RefundSelector` line `marker`), `ProductTile` (`reason`, `reasonLabel`, `stock`, `pinned`), `Dialog`.

## Owned paths
`apps/desktop/src/` (features/pos). K-POS-025 (settings) and K-PRC-016 (labels, till warning on outdated labels) run in parallel; K-PRC-016 also touches the sale line rendering: keep your changes to the grid zones, stock states and Retours.

## Requirements
- Replace the dynamic placeholder with the dynamic zone: `currentGrid().tiles` as `ProductTile`s with `reason` (Top ventes, Nouvel arrivage, À écouler) and price, 12 to 18 tiles, above the pinned zone; the pinned zone is unchanged and never moved.
- Stock states from `stockFlags()`: low → `stock="low"` badge; out → greyed « Rupture », still tappable, opening the confirmation `Dialog` before adding the line (also in the catalogue and search). A dynamic tile whose product went out of stock after the compute stays in place (invariant 7) but shows « Rupture » and asks for confirmation.
- Recompute: at register opening (first sale screen load of the day / sign-in) call `recomputeGrid('opening')` when `needsNightlyRecompute()`, and check again every few minutes for the nightly recompute when the app stays open past Paris midnight; deliveries already append one. Apply a new grid to the screen only when no ticket is open; while a ticket is open keep the frozen order and apply after it is completed, held or cancelled.
- Property test: random sequences of add line, complete, hold, delivery and recompute never change the rendered tile order while a ticket is open (invariant 7), and no out-of-stock product is ever placed by a recompute (invariant 8).
- Retours: lines with `stockFlag` show the « contrôle de stock » marker via `RefundSelector` `marker`.
- Keep adding a line under 300 ms (existing perf test stays green).

## Acceptance
`pnpm --filter @kilo/desktop test` with tests for each point, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`, `pnpm e2e --trace off` stays green (check port 4173 is free first; stop any server you start). i18n keys in one contiguous block of your own. Design-system components only (read docs/modules/design-system.md, docs/design-system/RULES.md, INDEX.md). Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md with components used.
