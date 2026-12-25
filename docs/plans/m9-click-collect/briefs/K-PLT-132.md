# K-PLT-132 Accounts, personal data store, order API, order sync and till order pricing

- Owner: backend-builder · sonnet · Wave 2 · Depends on K-PLT-131 (merged) · Paths: `packages/core/` (only small additive changes), `packages/db/`, `apps/server/`, `docs/modules/platform.md`, `docs/modules/pos.md`.
- Contracts from K-PLT-131 (`@kilo/core`): `buildOrderingStorefront`, `validateOrderRequest`, `priceOrder`, `availableSlots`, `orderStateMachine`, `reduceOrders`, `orderToTillDraft`, `formatOrderNumber`/`randomOrderNumber`, `ORDER_SETTINGS_KEY` and its codec, events `order.*`, `customer.registered|erased`. Read docs/modules/platform.md « Orders (M9) ».

## Server (Fastify, PostgreSQL)

1. Migration: `customer_pii` (customer_id PK, display_name, phone, email unique nullable, password_hash nullable, consent_at, created_at, erased_at), `customer_sessions` (token hash, customer_id, expires_at), `order_contacts` (order_id → customer_id or guest name+phone, also in a personal-data table). Personal data only in these tables; a test scans the events table after an order flow and fails on any personal value (D1). Migrations additive only.
2. Server-originated events: a dedicated server device identity in the hash chain for `order.placed`, `customer.registered`, `customer.erased`, and `order.cancelled` by the customer. Chain audit (existing verify) must pass with these events; test it.
3. Public routes (CORS `KILO_STOREFRONT_ORIGINS`, rate limits D9, body limit, JSON only):
   - `GET /v1/public/ordering` → `{ enabled, slots, settings summary }` from `buildOrderingStorefront` + `availableSlots`.
   - `POST /v1/public/customers` (sign-up: email, password ≥ 10 chars, display name, phone optional, consent required) → session; `POST /v1/public/sessions` (sign-in), `DELETE /v1/public/sessions/current` (sign-out); scrypt from node `crypto`, constant-time compare, generic error messages, lockout or throttle per email and IP.
   - Session transport: httpOnly Secure SameSite=Lax cookie when same origin, `Authorization: Bearer` otherwise; CSRF protection for cookie writes (double-submit token or Origin check).
   - `POST /v1/public/orders` (guest: name + phone + consent; or session) → validates with `validateOrderRequest`, prices with `priceOrder`, writes `order.placed` with frozen snapshots, returns `{ orderId, orderNumber, statusToken }`. Idempotency key header supported.
   - `GET /v1/public/orders/:orderNumber?token=` (status for guests via an unguessable status token) and `GET /v1/public/me/orders` (account history). `POST /v1/public/orders/:id/cancel` (customer, only while placed).
   - `POST /v1/public/me/erase` (RGPD erasure by the customer): writes `customer.erased`, blanks `customer_pii` and contact fields (this is the only update path on personal data, D1), keeps orders anonymised.
4. Device routes (paired device token, manager or cashier role as existing auth does): `GET /v1/orders/contacts?ids=` returns display name and phone for orders (never stored on the device), `POST /v1/customers/:id/password-reset` (manager, sets a temporary password, M9-5).

## Desktop data (packages/db)

5. Order events reach the desktop through the existing sync pull; a projection/query `queries.orders({status})`, `queries.order(id)`, and commands `acceptOrder`, `markLineUnavailable`, `markOrderReady`, `cancelOrder` (by store), `collectOrder(orderId, ticketId)`, `saveOrderSettings(settings)` writing the events with the device identity. Works offline (events queue for sync), as other commands.
6. Till order pricing (FISCAL, placeholder M9-9): `orderToTillDraft` lines may carry `priceOverride`. Add the minimum to the ticket path so a till line can charge the order's frozen unit price when it is lower than the current price (D3): an additive, optional field on the sale line event (e.g. `orderPrice { orderId, unitPriceTtcMicros, snapshotId }`), validated (only lower than current, only for a line coming from an order), rounding and VAT as for normal lines, invariant 3 kept (the frozen snapshot is recorded). Old events replay unchanged. Golden test.
7. Basket offers (« panier ») are not orderable in M9: the API rejects offer ids with a clear error code; document it.

## Acceptance

`pnpm --filter @kilo/core test`, `pnpm --filter @kilo/db test`, `pnpm --filter @kilo/server test` with PostgreSQL (new integration test: sign-up, guest order, account order, status, cancel, erasure, chain audit, PII scan), typecheck, lint. Docs updated (routes table, data model, privacy notes).
