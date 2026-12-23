# Task brief: K-POS-036 Retours modal, Clôture Z two columns, Prix cards

- Module: pos · Agent: frontend-builder · Model: sonnet
- Plan: docs/plans/ui-feedback.md, wave 2 (items 6, 7, 8, 9; decision U1) · Branch: kilo/ui-feedback

## Goal

Retours opens a ticket in a modal that grows out of the clicked row, with aligned columns, two refund buttons (espèces, carte) and restock on by default. Clôture Z uses a compact table on the left and the numpad on the right. Prix shows equal-size cards with truncated names.

## Read first

1. CLAUDE.md, and the Working rules in docs/plans/ui-feedback.md (setup, tests, commit format)
2. docs/modules/design-system.md, docs/design-system/RULES.md, docs/design-system/INDEX.md (updated by K-DSY-031 and K-DSY-032: read the new DataTable, Tabs, Dialog, TicketPanel, RefundSelector, PriceReviewCard and hover sections)
3. docs/modules/pos.md or docs/modules/platform.md (your module)
4. apps/desktop/src/features/pos/ReturnsScreen.tsx, ClosingScreen.tsx, PricesScreen.tsx and their tests

## Owned paths

- apps/desktop/src/features/pos/ReturnsScreen.tsx, ClosingScreen.tsx, ClosingScreen.test.tsx, PricesScreen.tsx, refundAmount*.ts, PosScreens.test.tsx (returns, closing and prices parts only)
- apps/desktop/src/i18n/fr.ts (additive)
- apps/desktop/e2e/ specs your change breaks
- docs/modules/pos.md (additive section)

K-POS-035 edits SaleScreen and the sale parts of PosScreens.test.tsx in parallel: keep to your parts.

## Acceptance criteria

1. Item 7 modal: clicking (or Enter on) a ticket row in Retours opens the ticket in the DS `Dialog` with `origin` = the clicked row's rect, so it grows from the row; closing returns to the list with focus back on the row. No route/page navigation any more. The ticket rows table shows the DS clickable-row hover.
2. Item 7 inside the dialog: the DS RefundSelector with aligned columns; the method toggle is gone; two actions « Rembourser en espèces <montant> » and « Rembourser par carte <montant> » (amount via eur(), R-C2) each record the refund with that method; « Remettre en stock » checked by default. Cheque refunds are no longer offered (decision U1: add a line « U-1 » for docs/plans/post-mvp-checklist.md in your report, do not edit that file). The refund events and amounts are unchanged (invariant 1; computeRefund untouched). Tests: both buttons call the refund with the right method; restock default true; dialog open/close.
3. Item 8 Clôture Z: two columns: left, the counted values / Z figures in a compact DataTable (rule 6: content-width columns stacked left); right, the Numpad. Responsive: below the DS breakpoint it stacks. Existing Z behaviour unchanged (tests stay green).
4. Item 9 Prix: product cards in PricesScreen all have the same size; a long product name is truncated with ellipsis on one line and the cost badge stays on the first line (DS PriceReviewCard behaviour from K-DSY-032; adopt it, no local CSS). Any DataTable here uses the compact default.
5. Item 6 for the tables of these three screens: compact default, no `layout="fill"` unless a column genuinely needs it (justify in report).
6. `pnpm --filter @kilo/desktop test`, `typecheck`, `pnpm lint`, prettier, desktop e2e green.

## Escalate if

- A DS piece is missing or does not behave as documented, any need outside the owned paths, any change to refund or closure events (fiscal chain: stop).

## Report

docs/harness/templates/agent-report.md with commit hash, i18n keys added, e2e specs changed.
