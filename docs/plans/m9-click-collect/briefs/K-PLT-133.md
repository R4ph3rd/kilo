# K-PLT-133 Store: checkout, guest and account orders, order status, account page

- Owner: frontend-builder · sonnet · Wave 3 · Paths: `apps/store/`, `docs/modules/platform.md`.
- Contracts: DS components from K-DSY-035 (`CheckoutForm`, `CheckoutContact`, `ConsentField`, `SlotPicker`, `OrderSummary`, `OrderStatusTimeline`, `OrderStatusBadge`, `AuthCard`, `AccountOrdersList`; see docs/design-system/INDEX.md « Checkout, account and orders »); server routes and types from K-PLT-132 (`@kilo/core` `orders/api.ts`, routes table in docs/modules/platform.md).

## Deliver

1. « Commander » in the cart opens the checkout (route `#/commande`) when `GET /v1/public/ordering` says enabled; otherwise keep the « Bientôt » notice (store setting). Basket offers in the cart: not orderable (D11), shown with « Panier à composer en magasin » and excluded from the order with a clear note.
2. Checkout page: `OrderSummary` (estimated totals for bulk with « estimé, pesé au retrait »), `SlotPicker` from the ordering slots (Europe/Paris display), then either `AuthCard` (sign in / create account) or « Commander sans compte » (`CheckoutContact` name + phone), `ConsentField` linking to a privacy page `#/confidentialite` (placeholder text with the « Décision provisoire » hint, M9-6), « Paiement au retrait en magasin » note, submit with an `Idempotency-Key`. Errors from the API in plain French (slot taken, product unavailable, limits, rate limit).
3. Confirmation and status page `#/commande/<number>?token=…`: `OrderStatusTimeline`, order number large, slot, pickup address and hours, « Annuler la commande » while placed. Guests keep the link (store it in localStorage too, and show it in the confirmation).
4. Account: sign in / sign up / sign out in the header (« Se connecter » becomes live), `#/compte` with profile, `AccountOrdersList`, « Supprimer mes données » (calls `/v1/public/me/erase` after a confirm dialog explaining what is erased and that orders are kept anonymised). Session: cookie when same origin, bearer token kept in memory and sessionStorage otherwise, per K-PLT-132.
5. Copy: now that orders exist, the landing and cart may say « Commandez en ligne, retirez en magasin » only when ordering is enabled; otherwise keep the M8 wording. Same rule for hero kickers.
6. The cart is cleared after a successful order.
7. Tests (unit) and e2e against a real server (desktop and mobile): guest order end to end, account sign-up then order then history, cancel, erasure, ordering disabled shows « Bientôt ». Screenshots at deviceScaleFactor 1 of checkout, confirmation and account at 390 and 1280 that you look at.
