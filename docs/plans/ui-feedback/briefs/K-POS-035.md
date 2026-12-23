# Task brief: K-POS-035 Sale screen: tabs, no reason pins, full-height ticket, no layout shift

- Module: pos · Agent: frontend-builder · Model: sonnet
- Plan: docs/plans/ui-feedback.md, wave 2 (items 1, 2, 3, 4; decision U3) · Branch: kilo/ui-feedback

## Goal

The sale screen shows the product zones as tabs, dynamic tiles without reason pins, a ticket that fills the full height with totals and payment at the bottom, and no layout jump when switching Montant libre ↔ Catalogue.

## Read first

1. CLAUDE.md, and the Working rules in docs/plans/ui-feedback.md (setup, tests, commit format)
2. docs/modules/design-system.md, docs/design-system/RULES.md, docs/design-system/INDEX.md (updated by K-DSY-031 and K-DSY-032: read the new DataTable, Tabs, Dialog, TicketPanel, RefundSelector, PriceReviewCard and hover sections)
3. docs/modules/pos.md or docs/modules/platform.md (your module)
4. apps/desktop/src/features/pos/SaleScreen.tsx, FreeAmountPanel.tsx, apps/desktop/src/app/aside.tsx, apps/desktop/src/App.tsx (shell, aside)

## Owned paths

- apps/desktop/src/features/pos/SaleScreen.tsx, FreeAmountPanel.tsx, WeighPanel.tsx, DynamicZone.test.tsx, SaleScreen*.test.tsx, PosScreens.test.tsx (sale parts only)
- apps/desktop/src/app/aside.tsx and the aside/shell layout part of apps/desktop/src/App.tsx (layout only)
- apps/desktop/src/i18n/fr.ts (additive)
- apps/desktop/e2e/ specs that your change breaks
- docs/modules/pos.md

Other wave-2 tasks edit ReturnsScreen, ClosingScreen, PricesScreen (K-POS-036), register (K-PLT-126), labels/management/settings (K-PLT-127), mobile (K-PLT-128). Do not edit those files.

## Acceptance criteria

1. Item 1: dynamic-zone tiles no longer show the reason pin (« Nouvel arrivage », « Top vente », …): stop passing `reason` to ProductTile in the dynamic zone. The scoring and ordering of the dynamic zone are unchanged (invariants 7 and 8). Update DynamicZone tests (assert no ReasonTag in tiles; ordering tests unchanged).
2. Item 2: the three stacked panels become the DS `Tabs` component with tabs « Zone dynamique », « Épinglés », « Catalogue » (i18n keys), default Zone dynamique, the choice kept while a ticket is open and after adding a line (decision U3). The pin-edit IconButton, CategoryTabs and SearchField live in the Catalogue tab. Scan and keyboard entry keep working from any tab. Tests for tab switching, default tab, and that the dynamic grid order does not change while a ticket is open.
3. Item 3: the ticket (TicketPanel in the shell aside) takes the full height; lines scroll; totals and Encaisser/Mettre en attente/Remise are pinned at the bottom of the window. Follow the K-DSY-032 report/README for what the app must do. e2e or test asserting the footer is at the bottom (Playwright: bounding box bottom ≈ viewport bottom) at 1280×800 and 1920×1080 with 0, 3 and 30 lines.
4. Item 4: switching Montant libre ↔ Catalogue moves nothing: the mode control, the held/abandon buttons and the TopBar stay at the same pixel positions (Playwright check of bounding boxes before/after). Root cause fixed, not masked (likely scrollbar appearance or a content-dependent width).
5. Hover (item 5) comes from the DS; do not add CSS. No hardcoded visual values (R-A2, R-A3, R-A6).
6. `pnpm --filter @kilo/desktop test`, `typecheck`, `pnpm lint`, prettier, desktop e2e green. Performance budget: add a sale line under 300 ms unchanged.

7. Known base break: on the M8 base, `pnpm --filter @kilo/desktop typecheck` fails in SaleScreen.tsx (~605) because K-DSY-028 (M8) replaced TicketPanel's `selectedLineId`/`onSelectLine`/`onRemove` with swipe actions on TicketLine. Adopt the current TicketPanel/TicketLine API (read its README and stories: line discount and line removal behind a swipe, R-G6) so typecheck is green, keeping line discount and line cancel reachable.

## Escalate if

- A DS piece is missing or does not behave as documented (component request to the orchestrator), any need outside the owned paths.

## Report

docs/harness/templates/agent-report.md with commit hash, i18n keys added, e2e specs changed.
