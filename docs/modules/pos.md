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

## Escalation triggers

Fiscal closure logic. Scale protocol or model choice. A missing design-system component (ProductTile, ZoneGrid, NumPad, WeightReadout, TicketLine).
