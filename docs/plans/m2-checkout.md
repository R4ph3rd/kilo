# Plan: M2 Checkout

- Slug: m2-checkout
- Date: 2026-12-15
- Branch: kilo/m2-checkout (from kilo/m1-receiving; re-merges it until M1 lands)
- Status: APPROVED (milestone plan approved by the human; detailed plan written by the orchestrator)

## Goal

A cashier sells by unit, by weight from the scale, in bulk with tare, by free amount on a category and by scanning weighed labels. Tickets take discounts, line cancels, holds, returns and cash, card or cheque payments. Each validated ticket is an append-only event with frozen prices and FEFO lot allocations, recorded offline first. The day ends with a Z closing that matches the cash counted. Exit criterion: a replayed day of sales closes with zero cash gap, and a 4-hour network cut loses no sale.

## Spec references

- « Module 2 : caisse dynamique »: sales modes, minimal register functions, stock rules. The dynamic zone and score are M4.
- « Conformité réglementaire »: anti-fraud law (closings, uneditable tickets, traced corrections) and metrology (weight read, never recalculated).
- « Plan de livraison », phase 2, exit criterion; transverse criteria: 4 h offline, no editable ticket.
- docs/modules/pos.md (sales modes, register functions, ticket events, performance budgets).

## Modules involved

- core (POS): pure ticket rules: line pricing, tare, weighed labels, discounts, VAT breakdown, payments and change, FEFO allocation, refund limits, Z totals.
- db: sale, refund, drawer and closing commands, plus projections and queries (tickets, Z, held drafts, manual price snapshots, containers and tares).
- devices: scale, ticket printer and cash drawer ports, with simulators only (hardware models are a human gate).
- design-system: POS component gaps and the M0 minors on DayClose, PaymentPanel and TicketPanel.
- desktop: Vente, Retours and Clôture screens, the manual price entry until M3, and the M2 acceptance e2e.
- analytics: checkout golden vectors and a replayable sales-day fixture.

## Tasks

| ID | Module | Owner | Model | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| K-POS-001 | pos | backend-builder | sonnet | M1 | `pnpm --filter @kilo/core test`, `src/pos/**`: line pricing (unit, weight × €/kg, tare net, free amount, weighed label price/weight), rounding, discounts, VAT breakdown, payments and change, FEFO and bin allocation (invariant 6), refund limits, Z totals; golden vectors from K-ANA-003 pass |
| K-ANA-003 | analytics | analysis-agent | sonnet | M1 | `uv run pytest`: reference ticket engine in Python; `fixtures/checkout_vectors.json` (≥ 60 cases); `fixtures/sales_day.json` (one store day, ≥ 250 tickets, refunds, expected Z per payment method and VAT rate, counted cash) |
| K-DSY-006 | design-system | design-system-agent | sonnet | M1 | `pnpm --filter @kilo/design-system test`: M0 F3, F4, F6 fixes; PaymentPanel cheque; ProductTile out-of-stock and low-stock states; gaps from the Vente/Retours/Clôture screen list checked against INDEX; stories, INDEX rows |
| K-PLT-015 | platform | backend-builder | sonnet | M1 | `pnpm --filter @kilo/core test` and `@kilo/db test`: `ScaleReader` (stable weight stream, read only), `TicketPrinter`, `CashDrawer` ports in core; simulators in db; weight passes through untouched (invariant 4 property test) |
| K-PLT-016 | platform | build-agent | haiku | none | actionlint and prettier: M0 F7 (`permissions: {}` on probe), F8 (`if-no-files-found: error`), F9 (licence step no longer silences errors) |
| K-POS-002 | pos | backend-builder | sonnet | K-POS-001, K-PLT-015 | `pnpm --filter @kilo/db test`: `completeSale`, `refund`, `openDrawer`, `closeDay`, `setManualPrice`, containers; ticket numbering per device; held drafts in local storage (not events); replay of `sales_day.json` gives the expected Z and zero cash gap; complete a 50-line sale < 500 ms on 1 year of data; 4 h offline sync of a day of sales, zero lost or duplicated |
| K-PLT-017 | platform | backend-builder | sonnet | K-POS-002 | `pnpm --filter @kilo/db test`: M0 F2: incremental `importRemote` (no full scan) and payload validation per event type for sale, refund, closing and stock events |
| K-POS-003 | pos | frontend-builder | sonnet | K-POS-002, K-DSY-006 | `pnpm --filter @kilo/desktop test`: Vente (catalogue and pinned zone, every sales mode, scale simulator, tare, discount, line cancel, hold and resume, out-of-stock confirmation, payments with change, optional ticket print, drawer), Retours, Clôture Z, manual price entry (manager) |
| K-POS-004 | pos | frontend-builder | sonnet | K-POS-003 | `pnpm e2e --trace off`: `m2-acceptance.spec.ts`: replay ≥ 30 tickets from `sales_day.json` through the UI, then Z with zero gap; 4 h offline with `page.clock` and `setOffline`, then sync with pending 0; add line < 300 ms and validate < 3 s measured |

## Waves

1. Wave 1 (contracts, components, fixtures): K-POS-001, K-ANA-003, K-DSY-006, K-PLT-015, K-PLT-016
2. Wave 2 (data layer): K-POS-002, then K-PLT-017
3. Wave 3 (screens): K-POS-003
4. Wave 4 (acceptance): K-POS-004, then `/test` and `/review`

K-POS-001 starts with its golden-vector format agreed with K-ANA-003. Both briefs give the same JSON shape, so the two run in parallel.

## Risks and assumptions

- **Prices before M3.** Selling needs a price, but the price engine lands in M3. M2 ships a manager-only manual price entry that writes a frozen snapshot (`price.proposed` then `price.validated`, origin `manual`). M3 replaces the entry, not the snapshot model.
- **Hardware.** No scale or printer model is chosen. Everything runs behind ports with simulators; real drivers come after the human's hardware choice. The scale simulator emits only stable or unstable readings and never edits a weight.
- **Ticket print.** It goes through the browser print pipeline from M1 (`app/print.tsx`). ESC/POS waits for a printer model.
- **Card payments.** The card terminal is standalone, so the cashier types the amount. There is no terminal integration.
- **Held tickets.** They are drafts, not business writes, so they live in local storage outside the event log and survive a restart.
- **Volume.** The event volume grows by roughly 300 tickets a day. K-PLT-017 removes the full-log scan on sync before the pilot.

## Decisions needed from the human

Each decision lists the default that applies if you give none.

- **FISCAL: Z closing content and format.** Default: totals per payment method and per VAT rate, ticket and refund counts, cash expected, counted and gap, plus the chain head hash, in one `day.closed` event. After a Z, sales go to the next business day. Only one Z per day and device. The monthly closing is M4.
- **FISCAL: cancelled lines and abandoned tickets.** Default: record them. Cancelled lines stay in the sale event as `cancelledLines`, and abandoned tickets with lines become a `sale.abandoned` event. This needs one new event type.
- **FISCAL: ticket numbering.** Default: a sequential number per device and business day, inside the event.
- **Line total rounding** (the spec is silent). Default: weight × price per kg is rounded half up to the cent. The weight itself is never rounded (invariant 4).
- **Discount rounding and VAT split.** Default: a ticket discount is spread across VAT rates in proportion to their totals, with the remainder cent on the largest rate.
- **Selling with zero theoretical stock, after confirmation.** Default: the shortfall goes to the last lot in FEFO order, which goes negative and shows in Stock as an inconsistency to correct.
- **Payment methods.** Default: cash, card and cheque. `voucher` is kept in the type but not offered.

## Definition of done

All tasks DONE and verified, `/test` green, `/review` APPROVE, human packet written. Merged into the working branch, then `main`.

## Added during the build

| ID | Owner | Model | State | Notes |
| --- | --- | --- | --- | --- |
| K-PLT-023 + K-POS-005 | backend-builder, frontend-builder | sonnet | DONE | Merge of the M1 review fixes into M2 (36d40cf) |
| K-PLT-024 | backend-builder | sonnet | DONE | Settings projection, `Product.itemCode`, business-day queries |
| K-DSY-008 | design-system-agent | sonnet | DONE | PaymentPanel received amount, ticket line selection, `eurPrecise` |
| K-PLT-025 | backend-builder | sonnet | DONE | M1 R2-1 (bin lot by fill time), R2-2 (incremental IndexedDB, warm projection) |
| K-PLT-026 | build-agent | haiku | DONE | M1 R2-5 (pair script documented, desktop dev-depends on server) |
| K-RCV-008 | frontend-builder | sonnet | DONE | Online-only first run, identity kept in IndexedDB (R2-4), supplier pack confirmation (R2-7) |
| K-POS-006 | frontend-builder | sonnet | DONE | POS screens use synced settings, item codes, received cash, line actions, business day |
| K-PLT-027 | build-agent | sonnet | DONE | `pg` dependency, PostgreSQL service in CI, dev script |
| K-PLT-028 | backend-builder | sonnet | DONE | PostgreSQL repository: events (append-only triggers), device registry, pairing; schema migrations; R2-3 (trustProxy, device revoke). Open: production needs a `kilo_app` role before first boot (human gate, deployment) |
| K-POS-007 | frontend-builder | sonnet | DONE | Price-embedded label scans without a catalogue price (spec line 196), found by K-POS-004 |
| K-PLT-029 | build-agent | haiku | DONE | CI.md points at the PostgreSQL setup |
| K-PLT-017 | backend-builder | sonnet | SUPERSEDED | Covered by K-PLT-019 (incremental import) and K-PLT-023 (payload guards) |

## Human decisions (2026-12-15, after the M1 approval)

- **Online only for now.** No offline-only store: a register must pair with a server before its first use. Once paired, it sells and receives offline as before (invariant 2). Standalone registers are deferred to a later MVP stage.
- **PostgreSQL moves forward from M5.** The server gets its PostgreSQL adapter now. This approves the `pg` dependency.
- **M3 labels.** A label queued with a `pending` price snapshot is blocked in the print queue until the price is validated, then bound to that snapshot (invariant 3).

## Open question for the human review

- **Fractional pieces.** The fixture sells some items in half pieces (1.5 potiron); the quantity stepper accepts whole pieces only and the spec is silent. Default kept: whole pieces, a half item is sold by weight.

## Review round 1 fixes (docs/reviews/m2-checkout-round-1.md)

| ID | Owner | Model | Closes | State |
| --- | --- | --- | --- | --- |
| K-PLT-030 | backend-builder | sonnet | F1 server build | DONE |
| K-PLT-031 | build-agent | haiku | F1 guard: build in CI | DONE |
| K-POS-008 | backend-builder | sonnet | F3 price label on kg product | DONE |
| K-POS-009 | backend-builder | sonnet | F4 bin shortfall lot, F7 engine guards | DONE |
| K-POS-011 | frontend-builder | sonnet | F5 grid-freeze test, F6, F8, F11 | DONE |
| K-DSY-009 | design-system-agent | haiku | F9 type tokens | DONE |
| K-POS-010 | backend-builder, frontend-builder | sonnet | F2 late Z, plus unbroken ticket numbering per register | DONE |
| K-POS-012 | frontend-builder | sonnet | F10 receipt content | DONE |
| K-POS-014 | backend-builder, frontend-builder | sonnet | F12 lost open tickets recorded | DONE |
| K-DSY-010 | design-system-agent | sonnet | F6 RefundSelector `amountOf` and labels | DONE |
| K-POS-015 | frontend-builder | sonnet | Screens for K-POS-010, K-POS-014, K-DSY-010, receipt core fields | DONE |
| K-POS-016 | frontend-builder | sonnet | Open ticket kept across screen changes, never overwritten | DONE |
| K-PLT-032 | backend-builder | sonnet | `DraftStore.saveOpen`: fresh id for a new ticket, `open_ticket_conflict` instead of an overwrite | DONE |

F3 and F4 follow the reviewer's defaults (weight derived from the label price and the snapshot in force; shortfall on the lot of the latest fill, per invariant 6); the human is asked to confirm. 

## Human decisions (2026-12-15, M2 review round 1)

- **Forgotten Z: late Z allowed.** The closing screen proposes the oldest unclosed day; that day's sales stay in its Z, the next day's sales stay on their own day; future days are refused. Only the Z closes a business day.
- **Receipt content now.** The printed ticket shows date and time (Europe/Paris), VAT per rate and the store's legal mentions from settings.
- **Ticket numbering: unbroken per register.** One continuous sequence per device, never reset at the Z.
- **Lost open tickets are recorded.** The open ticket is persisted as it is built; at the next start it is written as `sale.abandoned`.

## Orchestrator decisions during the round 1 fixes

- **Zero-total lines stay valid** (F7): the golden vectors define them (free item, tare equal to gross). Sub-cent amounts and VAT above 100 % are rejected.
- **Deferred to M3:** a "contrôle de stock" marker on sale lines flagged `no_price_snapshot` needs a `TicketLine` marker slot in the design system; the flag is already recorded in the event.
- **Deferred:** pre-M2 raw type sizes left in `kilo.css` (found by K-DSY-009), to be cleaned up with the M3 design-system work.

## Review round 2 fixes (docs/reviews/m2-checkout-round-2.md)

| ID | Owner | Model | Closes | State |
| --- | --- | --- | --- | --- |
| K-POS-017 | backend-builder | sonnet | R2-F1, R2-F4 (closeDay guards), R2-F2 and R2-F6 backstops in db | DONE |
| K-POS-018 | frontend-builder | sonnet | R2-F2 (ticket id from creation), R2-F3, R2-F5, R2-F6 UI parts, R2-F7, R2-F1 UI (next Z due), R2-F8 comment | DONE |
| K-DSY-011 | design-system-agent | haiku | `DayClose` hides its action without `onClose` (escalated by K-POS-018) | DONE |
| K-POS-019 | frontend-builder | haiku | Closing test follows K-DSY-011 | DONE |
| K-PLT-033 | backend-builder | haiku | R2-F8 draft id comments | DONE |

Shared contract between the two tasks:
- `closeDay` throws `KiloError('invalid_input')` for a day after today's Paris calendar date or an impossible date, and `KiloError('day_empty')` for an earlier day with no activity.
- `completeSale` and `abandonTicket` are idempotent per ticket id: a sale of an id already abandoned or sold throws `duplicate_ticket`; a second abandon of the same id writes nothing and returns the existing event.
- A recovered lost ticket is dated at `OpenTicket.openedAt` and priced with the snapshots in force then, so it counts in the Z of the day it was opened while that day is open (otherwise on the current business day).

Orchestrator default, for human confirmation in the packet: the reviewer's proposal that a ticket lost on day D counts in D's Z, dated when it was opened, follows the human "late Z" decision (each sale belongs to its own day).
