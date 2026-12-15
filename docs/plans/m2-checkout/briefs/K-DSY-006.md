# Task brief: K-DSY-006 POS components for checkout

- Module: design-system. Agent: design-system-agent. Model: sonnet. Plan: docs/plans/m2-checkout.md, wave 1.

## Read first
CLAUDE.md, docs/design-system/RULES.md, INDEX.md, docs/modules/design-system.md, docs/modules/pos.md, docs/reviews/m0-foundations-round-3.md (F3, F4, F6), the components ProductTile, TicketLine, TicketPanel, ScaleReadout, TarePicker, PaymentPanel, DayClose, Numpad, Dialog, CategoryTabs, SearchField.

## Owned paths
`packages/design-system/**`, `docs/design-system/**`.

## Requirements
- M0 minors:
  - F3: DayClose computes the gap from the displayed (cent-rounded) amounts, or shows the exact sub-cent value; it never shows two equal amounts with a non-zero gap.
  - F4: PaymentPanel bounds `defaultReceived` consistently with what it displays.
  - F6: remove the unused `isCentAligned`; TicketPanel hides a discount line that rounds to 0,00 €.
- PaymentPanel: method `cheque` with a label. The `card` method has the amount typed (no terminal integration). A `methods` prop restricts which methods are shown.
- ProductTile: `stock: 'ok'|'low'|'out'`. `out` greys the tile and shows « Rupture », but it stays clickable so the app can ask for confirmation. `low` shows a warning badge. Make sure the reason chip slot exists (used in M4).
- TicketLine and TicketPanel: show a cancelled line (struck through, excluded from the total), a line discount, tare and net weight for bulk lines, and a weighed-label origin. Add a ticket number in the header slot.
- ScaleReadout: unstable and disconnected states that are visually distinct (validation disabled). It displays the grams it is given without rounding them (invariant 4).
- DayClose: rows per payment method and per VAT rate, a counted-cash entry, and the gap with a severity tone.
- Gap check: take the screen list below and check each need against INDEX. Add what is missing as indexed components or variants, and list each one in your report. Screen list:
  - Vente: catalogue with CategoryTabs and SearchField, pinned zone grid, ticket panel, scale panel, tare picker, discount dialog (percent or amount), held tickets list, out-of-stock confirmation.
  - Retours: ticket lookup, selection of lines and quantities to refund.
  - Clôture Z.
- Stories and tests for every change. Update the INDEX rows. Everything stays additive.

## Acceptance
`pnpm --filter @kilo/design-system test` and `... typecheck`, `STORYBOOK_OUT=/tmp/sb7 pnpm --filter @kilo/design-system build-storybook`, `pnpm lint`, `pnpm exec prettier --check .` exit 0.

## Report
Commit `K-DSY-006: POS components for checkout, M0 minors` (no push). Agent-report format with CONTRACTS.
