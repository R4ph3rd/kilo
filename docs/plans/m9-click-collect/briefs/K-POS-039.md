# K-POS-039 Till: « Commandes » screen, order to ticket, order settings

- Owner: frontend-builder · sonnet · Wave 3 · Paths: `apps/desktop/src/`, `apps/desktop/e2e/`, `apps/server-launcher/src/` (version mock only).
- Contracts: DS `OrderCard`, `OrderQueue`, `OrderDetail`, `SideNav` badges, `Button loading`, `Icon phone` (INDEX.md); db `kilo.queries.orders({status})`, `order(id)`, `orderSettings()`, `orderTillDraft(id)`, commands `acceptOrder`, `markLineUnavailable`, `markOrderReady`, `cancelOrder`, `collectOrder`, `saveOrderSettings`; device route `GET /v1/orders/contacts?ids=` (name and phone, fetched on display, never stored); errors `order_price_invalid`, `order_state`.

## Deliver

1. Nav entry « Commandes » (icon cart) with a badge of orders to accept. Screen with `OrderQueue` (À accepter, En préparation, Prêtes); cards sorted by slot then number, and the order never re-sorts while the cashier interacts (same spirit as invariant 7). New orders arrive through sync; show a discreet notice and the badge.
2. Card actions: Accepter, Marquer prête, Encaisser, Annuler (reason). `OrderDetail` in a Dialog: lines with « indisponible » toggle (before ready), contact (name, phone with call link) fetched from the server when online; offline shows « Coordonnées disponibles en ligne ».
3. « Encaisser » on a ready order: loads `orderTillDraft(id)` into the till as a new ticket (refuse if a ticket is open: ask to hold it first), copying `line.orderPrice` onto draft lines; weight lines show « à peser » and must be weighed on the scale before validation (invariant 4); unit lines prefilled. After `completeSale`, call `collectOrder(orderId, sale.id)`. Offline works for the sale (invariant 2).
4. Gestion › « Commandes en ligne » (manager): enable or disable, slot length, preparation delay, days ahead, structured opening hours, with `ActionFeedback`; « Décision provisoire » hints for M9-3, M9-4. Manager action « Réinitialiser le mot de passe d'un client » (M9-5) from an order's detail, showing the temporary password once.
5. Error messages for `order_price_invalid` and `order_state` (i18n).
6. Trial data: if the loader already imports `orders` samples from the trial datasets, show them; if not, report it (do not edit packages/db).
7. `apps/server-launcher/src/mock.ts` and its test: version 0.1.0.
8. Tests (vitest) and e2e: an order placed through the real server API appears in the queue, is accepted, a line marked unavailable, marked ready, encaissé with a weighed line, and collected; the ticket total uses the order price when lower. Screenshots at deviceScaleFactor 1 of the queue and the detail at 1280 and 1024 that you look at.
