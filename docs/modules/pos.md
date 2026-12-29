# Module: POS and dynamic cash register (POS)

The sales screen reorganizes part of its grid from stock, arrivals and past sales. The zone that moves is separate from the zone that staff know by heart.

## Owners and paths

- backend-builder: `packages/core/src/pos/` (score, allocation, ticket rules), `packages/db/` (sale, sale_line, pos_layout, pos_tile)
- frontend-builder: `apps/desktop/src/features/pos/`
- analysis-agent: reference score and golden vectors in `analytics/`

## Three zones

- Pinned: tiles placed by the manager, never moved automatically
- Dynamic: 12 to 18 computed tiles at the top, each with a reason chip (best seller, new arrival, to clear)
- Catalogue: category navigation and search, always available

## Score of a dynamic tile

```
score = 0.5 * popularity + 0.3 * arrival + 0.2 * clearance
```

- popularity: quantity sold over 14 days, recent 3 days weighted higher, normalized 0 to 1 within the category. Weekday effect when history exceeds 8 weeks.
- arrival: 1 on the delivery day, linear decay to 0 after 72 hours
- clearance: ramps 0 to 1 when the current lot's DLC falls under the category threshold (3 days fresh, 10 days dry)

Weights and thresholds are store parameters (`pos.dynamic.params`), editable by the manager in Réglages « Caisse dynamique » with validation and a reset; the weights need not sum to 1. Product low-stock thresholds are editable on the product. Every change is journaled in the JET. Initial values come from this file and are tuned during the pilot. Reference implementation and golden vectors: `analytics/` (`scoring_vectors.json`); core: `packages/core/src/pos/score.ts` (`scoreProducts`, `selectDynamic` with reason `top`, `new` or `expiring`, `lowStock`).

## Stock rules

- Zero stock: removed from the dynamic zone, greyed in the catalogue with an out-of-stock label. Sale remains possible after confirmation (theoretical stock can be wrong).
- Low stock (under product threshold or under one day of average sales): warning badge.
- An out-of-stock product never takes a top slot (invariant 8).

## Grid stability (invariant 7)

Recompute at register opening, after each validated delivery, nightly, and when a product of the current grid runs out of stock (trigger `stock`). Each recompute is a `grid.computed` event with its result, so the grid shown can be replayed; on equal timestamps the latest in log order wins. Apply changes only when no ticket is open: a product that runs out during an open ticket stays greyed « Rupture » until the ticket is completed, held or cancelled, then leaves the zone. A tile never moves during a sale. Cold start with under 14 days of history: replace popularity by arrival order and manual pinning.

## Outdated price labels

A weighed label whose price differs from the current price is charged at the current price for its printed net weight, flagged `labelPriceOutdated`, and shows « Étiquette périmée : prix actuel appliqué ». A price change queues reprints of the printed unsold labels (« Étiquettes à remplacer »).

## Sales modes

Unit, weight (stabilized scale weight times price per kg), bulk with tare (container tare or typed tare, net weight computed), free amount on a category, scan of a weighed label (EAN-13 with embedded price or weight).

## Minimal register functions

Percent or amount discount, line cancel, hold ticket, return, ticket print optional, daily closure (Z), drawer open and close. Payments: cash, card (standalone terminal, amount typed), cheque.

## Ticket events

Every ticket is an append-only event with frozen prices and the allocated lot per line (FEFO, invariant 6). Fiscal chain code is flagged FISCAL.

## Acceptance (module level)

- Add a line under 300 ms, ticket validated under 3 s after the last scan.
- Top 12 products of the week reachable in one tap from the home screen.
- Offline: a 4-hour network cut loses no sale.
- Property test: the grid never changes while a ticket is open.

## Recovering an abandoned ticket and bag tares (K-POS-034)

- `kilo.recoverAbandonedTicket(abandonedTicketId, drafts?)` appends `sale.recovered { abandonedTicketId, ticketId, deviceId, businessDay, priceChangedProductIds }` and returns `{ draft, recoveredFrom, priceChangedProductIds, event }`. The draft is a NEW open ticket (new id, `TicketDraft.recoveredFrom`); with a `DraftStore` it is saved as the open ticket first (non-empty slot: `open_ticket_conflict`, nothing written). Errors: `not_found`, `already_recovered`, `not_recoverable` (not the latest abandoned ticket of this register on the current business day, or another register).
- Prices (invariant 3): lines keep the snapshots they had (`snapshotId` pinned). Products whose current price differs are listed in `priceChangedProductIds` so the UI flags them. Cancelled lines stay cancelled and line and ticket discounts are reapplied (K-POS-036): `sale.abandoned` carries the optional `cancelledLineIndexes`, `lineDiscounts: [{ lineIndex, discount }]` and `ticketDiscount`, indexes being positions in `lines`. Events written before have none, and their lines all come back active and undiscounted. Abandoned and recovered tickets are not sales. FISCAL (placeholder, to confirm for NF525): `sale.recovered` is a new event type; the abandonment stays in the journal and the Z counts it as abandoned.
- `kilo.queries.recoverableAbandonedTicket()` gives `{ ticketId, businessDay, reason, lineCount, totalMicros, openedAt?, abandonedAt } | null`; `lineCount` counts active lines only.
- Bag tares: settings `tare:bag_kraft` and `tare:bag_plastic` (grams, integers 0 to 200, manager only). `kilo.saveBagTares({ kraftGrams?, plasticGrams? })` (or `setSetting` with the key), `kilo.queries.bagTares()` returns both with defaults 8 g and 3 g (Décision provisoire). The weighing step passes the value as `tareGrams` of the weight line.

## Order pickup ticket (K-PLT-132, FISCAL, placeholder M9-9)

A unit or weighed draft line may carry `orderPrice { orderId, unitPriceTtcMicros, snapshotId }` (from `kilo.queries.orderTillDraft`), copied onto the sale line and part of the signed ticket. It applies only when strictly lower than the current price; otherwise the current price is charged and nothing is recorded. Refused with `order_price_invalid` unless the order is `ready`, the product and kind are an available line of it, price and snapshot are the order's own, no more pieces than ordered (one weighed line per order line), and no earlier ticket used it. Rounding, VAT and FEFO are unchanged; the weight comes from the scale. Abandoned and recovered tickets keep the reference. Sales without the field are unchanged. After `completeSale`, call `collectOrder(orderId, sale.id)`.

## Escalation triggers

Fiscal closure logic. Scale protocol or model choice. A missing design-system component (ProductTile, ZoneGrid, NumPad, WeightReadout, TicketLine).

## Till feedback (K-POS-033)

- Ticket lines show the product name only (`compact`), quantity pill and total. A line has no selected state: « Remise » and « Supprimer » are the two round buttons of the sideways swipe (keyboard: focus the line, ArrowLeft). The ticket panel scrolls inside the screen, total and Encaisser stay visible.
- Abandoned-ticket banner: « Récupérer le ticket » (`recoverAbandonedTicket`, lines with a changed price get « Prix modifié depuis ») or « Ignorer ». Décision provisoire M8-15 (NF525 treatment to confirm).
- Weighing: « Sac kraft » and « Sac plastique » next to « Sans contenant » (grams from Gestion > Sacs de pesée, 0 to 200, defaults 8 g and 3 g, Décision provisoire M8-16); the manual-entry icon button sits next to the weight value.
- Catalogue pin edit uses the `pin-edit` icon; a tap on a tile only flashes, `selected` is for pin-edit mode.

## Imported sales history in the dynamic grid (K-PLT-156)

The grid data layer adds the imported history of the former till (`sales_history.imported`) to Kilo sales: quantities per product and Europe/Paris day, and the first day of activity. Scoring rules are unchanged. Rows without a product, or in another unit than the product's, are ignored; a product-day with more refunds than sales counts zero. A day with Kilo sales counts Kilo sales only, unless the user included the imported day. Low-stock flags still use Kilo sales only. An import writes no `grid.computed` event: an open ticket never sees the grid move (invariant 7); the next recompute uses the history.
