# Task brief: K-POS-003 Vente, Retours, Clôture screens

- Module: pos. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m2-checkout.md, wave 3.

## Read first
CLAUDE.md (invariants 2, 3, 4, 7, 8), docs/plans/m2-checkout.md, docs/modules/pos.md, docs/modules/design-system.md, docs/design-system/RULES.md, INDEX.md, the K-POS-002 and K-PLT-015 CONTRACTS (createKilo additions, DraftStore, device ports), apps/desktop/src/app/{services,access}.tsx, the receiving feature (for patterns).

## Owned paths
`apps/desktop/src/**`.

## Requirements
- **Vente (cashier and manager)**
  - Layout: a pinned zone (manager pins tiles; stored as `settings.changed`) and a catalogue (CategoryTabs + SearchField, out-of-stock tiles greyed with « Rupture » and a confirmation Dialog before selling). The dynamic zone comes in M4; leave a slot. The grid never reorders while a ticket is open (invariant 7).
  - Unit mode: tap or scan (useScanner), quantity editable.
  - Weight mode: ScaleReadout bound to the `ScaleReader`. Validation only on a stable reading. The weight shown and recorded is exactly the reading (invariant 4).
  - Bulk mode: tare via TarePicker (containers) or a typed tare.
  - Free amount on a category.
  - Weighed-label scan: price or weight embedded, using the store's layout setting.
  - Line cancel, percent or amount discount (line and ticket), hold and resume, abandon (records `sale.abandoned`).
  - Payment: cash, card (amount typed) and cheque, split payments, change. On a cash sale, open the drawer through `CashDrawer`. Ticket printing is optional (a toggle), through the `TicketPrinter` port. The browser-print implementation reuses `app/print.tsx`.
  - Performance: adding a line takes < 300 ms. Avoid re-reading the whole state per keystroke; use memoised queries.
- **Retours:** find a ticket by number and day, or by scanning its barcode if the ticket prints one; select lines and quantities (refundable only); choose the refund method; record.
- **Clôture Z (manager):** shows `zPreview` in DayClose, takes the counted cash, then confirms. A Z that is already done shows the closed state.
- **Prix (manager):** a minimal manual price entry per product, until M3.
- **Dev scale simulator panel:** shown only in dev/e2e builds (`import.meta.env.DEV` or a `?sim=1` flag), to set the weight and stable/unstable. It is used by the e2e.
- i18n keys in fr-FR, design-system components only. Request any missing component through an escalation.
- Tests: Vitest for each mode, discounts, hold/resume, out-of-stock confirmation, payments and change, refund, Z, and the property test « the grid does not change while a ticket is open ».

## Acceptance
`pnpm --filter @kilo/desktop test`, `... typecheck`, `pnpm lint`, `pnpm exec prettier --check .` and `pnpm e2e --trace off` (the existing specs stay green) exit 0.

## Report
Commit `K-POS-003: Vente, Retours, Clôture and manual prices` (no push). Agent-report format, with the design-system components used per screen.
