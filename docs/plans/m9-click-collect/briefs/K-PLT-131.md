# K-PLT-131 Order and customer domain (core contracts)

- Owner: backend-builder · sonnet · Wave 1 · Paths: `packages/core/`, `docs/modules/platform.md`.

## Deliver (pure TypeScript in `packages/core/src/orders/`, exported from the package)

1. Types: `OrderLine` (productId, kind unit | weight, quantity in milli-units or requested grams, frozen `priceSnapshot` from the storefront: unit price TTC micro-euros, VAT bp, label, snapshot id), `Order`, `OrderStatus` (placed, accepted, ready, collected, cancelled), `PickupSlot` (start, end UTC), `CustomerRef` (opaque id, never personal data), `OrderNumber` (short human « K-4821 », generator from a counter or random with collision check hook).
2. Events added to the event catalogue (types, payload guards, hashing like existing events): `order.placed`, `order.accepted`, `order.line_unavailable`, `order.ready`, `order.collected` (ticketId), `order.cancelled` (by: store | customer, reason code), `customer.registered` (customer id only), `customer.erased` (customer id). No personal field in any payload; add a test that walks every order and customer payload type and fails on keys like name, phone, email, password.
3. `validateOrderRequest(request, storefront, now, settings)`: checks products are published and orderable, quantities and grams within limits (bulk: the storefront weight choices or a range), slot inside the pickup rules (`slot_minutes`, `min_prep_minutes`, `max_days_ahead`, opening hours from the storefront pickup info), online orders enabled; returns typed errors.
4. `priceOrder(lines, storefront)` freezes snapshots and computes the estimated total (bulk = requested grams × unit price, rounded like the till's line rounding; reuse the existing pricing helpers, never floats).
5. `availableSlots(pickup, openingHours, now, tz Europe/Paris)` lists slots.
6. `orderStateMachine`: allowed transitions and a reducer `reduceOrders(events)` to an order projection.
7. `orderToTillDraft(order, currentPrices)`: lines for the till: unit lines with quantities; weight lines marked « à peser » with no weight (invariant 4: weight comes from the scale at pickup); price = min(frozen, current) per D3; unavailable lines skipped.
8. Golden vectors: read `analytics/fixtures/golden/orders.json` if present (K-ANA-014 writes it with the shape below) and run them in a test that skips cleanly when the file is absent. Shape: `{ "cases": [ { "name", "storefront", "request", "now", "expected": { "ok", "estimatedTotal", "errors", "slots" } } ] }`. Write 6 such cases yourself inside core tests so the code is covered now.

## Acceptance

`pnpm --filter @kilo/core test`, typecheck, lint. Docs: an « Orders (M9) » section in docs/modules/platform.md describing events, state machine and the vector shape.
