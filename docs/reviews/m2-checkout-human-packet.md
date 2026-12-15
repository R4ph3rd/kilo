# M2 Checkout: human review packet

The automated review gave **APPROVE** in round 3 (`docs/reviews/m2-checkout-round-3.md`). Round 1 asked for changes (1 BLOCKER, 4 MAJOR) and round 2 asked for changes (3 MAJOR introduced by the round 1 fixes). All of them are closed, with probes and mutation tests as evidence in the review files.

## What M2 delivers

- **Till (Vente).** Products sell by the piece, by weight on the scale, by amount, and from weighed labels with the price or weight built into the barcode. Weighing needs a stable reading, and the scale weight is never changed by the software. Pinned tiles and a dynamic grid are available; the grid never reorders while a ticket is open. Line and ticket discounts are available, along with held tickets and free amounts. Payment is by cash with change, card, cheque or split.
- **Receipt.** It shows the date and time (Paris), VAT per rate and the store's legal mentions, which the manager enters in Settings. Ticket numbers form one unbroken sequence per register.
- **Stock.** Sales draw from lots earliest expiry first. Bulk bins draw from their latest fill, and any shortfall goes to that lot. A price label on a kilo product takes price ÷ price per kilo grams from stock.
- **Returns (Retours).** A refund by line and by quantity shows exactly the amount it records. Restocking is optional.
- **Closing (Clôture Z).** The Z counts cash with the gap, and gives totals by payment method and by VAT rate. A forgotten Z can be done later. A Z for a future date, an impossible date or an empty past day is refused.
- **Lost tickets.** The open ticket is saved as it is built. A ticket lost to a crash or reload is recorded as abandoned at the next sign-in, dated when it was opened, exactly once.
- **Server.** PostgreSQL storage keeps the event table append-only through database triggers, and schema migrations run at start. An admin command revokes a register. The failed-PIN lockout can't be bypassed by spoofing the address a proxy forwards. CI now builds the server.

## Acceptance

| Criterion | Result |
| --- | --- |
| A full day replayed through the screens closes with a zero cash gap | e2e M2 (a): 34 tickets and 4 refunds from `sales_day.json`, gap 0 |
| 4 h offline, then sync | e2e M2 (b): every sale works offline, and each event reaches the server exactly once |
| Add a sale line under 300 ms | p95 6.5 to 7.5 ms |
| Ticket validated under 3 s after the last scan | 163 to 183 ms |
| Core rules match the reference vectors | 87 golden vectors, plus 16 to 18 mutations per review round caught |

Local run on the reviewed commit: lint, typecheck, format and build all clean. Unit tests: core 270, design system 332, db 277, server 185 (with PostgreSQL), desktop 181. Python tests: 129. e2e: 14. Details in `docs/reviews/m2-checkout-test.md`.

## How to try it

1. `scripts/dev-postgres.sh`, then start the server with `KILO_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test KILO_ADMIN_TOKEN=<choose one> pnpm --filter @kilo/server dev`. Without `KILO_DATABASE_URL` the server keeps its data in memory.
2. Create a pairing code: `KILO_ADMIN_TOKEN=<same> pnpm --filter @kilo/server pair --store demo`.
3. Run `pnpm --filter @kilo/desktop dev`, open the app with `?sim=1` (the scale simulator is available in dev builds only), pair with the code, create the manager, and sell.
4. In Settings, fill in the legal mentions. Then sell, refund under Retours and close under Clôture.

## Your decisions applied (2026-12-15)

- Online only for now: a register pairs before its first use, then sells offline as before.
- PostgreSQL brought forward (the `pg` dependency is approved).
- M3 labels with a pending price are blocked until the price is validated.
- A forgotten Z can be done late. Each sale stays on its own day.
- The receipt shows the date and time, VAT per rate and the legal mentions.
- Ticket numbers form one unbroken sequence per register.
- Lost open tickets are recorded as abandoned.

## Defaults applied, waiting for your confirmation

1. **Lost ticket dating (FISCAL).** A ticket lost on day D counts in D's Z, dated when it was opened, while D is still open. If D is already closed, it goes on the current day. The reviewer agrees.
2. **Price label on a kilo product.** Grams = label amount ÷ price per kilo, rounded half up. With no price per kilo, the line is recorded without taking stock and flagged for a stock check.
3. **Bulk bin shortfall.** It goes to the lot of the latest fill (invariant 6).
4. **Pieces.** The till sells whole pieces only. A half item is sold by weight.
5. **Zero-amount lines.** A 0,00 € line is allowed (a free item), as the reference vectors define. Sub-cent amounts and VAT above 100 % are refused.

## Questions open for you

1. **FISCAL: Z of the current day at any hour?** After a late sale, the closing screen offers today's Z the next morning without a hint. Closing it then moves that day's later sales to the next day (R3-F3). Options: keep, warn, or forbid before a set hour.
2. **Receipt without a store name.** It currently prints the demo name « Épicerie du Marché », and the till warns the manager. Should it print a neutral label instead, or block printing until the name is set (R3-F4)?
3. **Deployment.** The PostgreSQL role `kilo_app` must exist before the server's first start, with `KILO_MIGRATION_DATABASE_URL` pointing at the owner role. Otherwise the server runs as the table owner, which could disable the append-only triggers. See `apps/server/README.md`.

## Follow-ups (MINOR, carried into M3)

- **R3-F1 (FISCAL).** `abandonTicket` must also refuse an id that was already sold. Today it can be reached only when local storage fails right after a sale, and the cashier is warned when that happens. One-line fix, planned as the first backend task of M3.
- **R3-F2 (FISCAL).** A recovered ticket must not be dated before the last closed day. This can't be reached through the UI today, because recovery runs before any sale.
- **R3-F5.** The closing screen can show a stale state if it stays open past midnight. The backend still refuses a future day.
- **R3-F6, R3-F7, R3-F8 (NIT).**
  - The `openedAt` comparison is done on strings.
  - Recovery could run on the in-memory fallback draft store; this predates M2.
  - The simulator code is still in production bundles, though it can't be enabled there.
- A "contrôle de stock" marker on sale lines without a price per kilo needs a `TicketLine` slot in the design system.
- Some older raw type sizes remain in `kilo.css`.
