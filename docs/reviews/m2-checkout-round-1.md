# Review: m2-checkout, round 1

- Reviewer: reviewer (opus)
- Branch: kilo/m2-checkout against origin/main (4118771)
- Commit reviewed: 0a2b9de
- Date: 2026-12-15

## Verdict

CHANGES_REQUESTED

One BLOCKER: the server no longer compiles with its build config, so `pnpm build` and the documented `pnpm --filter @kilo/server pair` and `dev` scripts fail. Pairing is the only way to start a register under the "online only" decision. Four MAJOR findings, each reproduced by a probe:
- A Z that was not done on its day can never be done from the UI, and every later business day is then labelled one day late.
- A price-embedded label on a product sold by the kilo removes 1 kg of stock whatever the label's weight.
- A bulk-bin shortfall is booked to a lot the bin no longer holds.
- The invariant 7 property test still passes when the grid freeze is removed.

The checkout rules, Z arithmetic, refunds, FEFO, offline sync, PostgreSQL append-only storage and the performance budgets all hold under the reviewer's reruns and mutations.

## Verification run by the reviewer

All runs were on 0a2b9de, with `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test` and a local PostgreSQL server.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm test` | pass | core 260, design-system 325, db 247 + 1 skipped (pre-existing M1 synthetic-year test, fixture not generated), server 185 (the PostgreSQL suites ran, none skipped), desktop 156 |
| `cd analytics && uv run pytest -q` | pass | 129 passed |
| `pnpm e2e --trace off` | pass | 14 passed. M2 (a): 34 tickets, 4 refunds, gap 0. M2 (b): pending 3, 6, 9, 12 per offline hour, then 0, every event received once. M2 (c): add-line p95 6.7 ms (budget 300), validation 154.9 ms (budget 3000) |
| `pnpm build` | **FAIL** | `apps/server build: src/test-support.ts(5,31): error TS2835` (also lines 6 and 7). See F1 |
| `pnpm --filter @kilo/server pair` | **FAIL** | Same TS2835 errors. The documented pairing path is broken |
| `pnpm --filter @kilo/desktop build` | pass | |

The test report's figures match the reviewer's reruns except for the build, which `/test` did not run. CI does not run `pnpm build` or the server build either (`.github/workflows/ci.yml`, `checks` job), so the BLOCKER would reach `main` green.

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-POS-001 | Line pricing per kind, half up to the cent, weight untouched | yes | `packages/core/src/pos/line.ts`; mutation M5 (truncating instead of half up) fails 8 core tests and 1 db test |
| K-POS-001 | Discounts, VAT split, payments, change from cash only | yes, with F7 | `pos/ticket.ts`; 87 golden vectors pass (`vectors.test.ts`, fixture loaded, not skipped) |
| K-POS-001 | FEFO and bin allocation, shortfall flagged `oversold` | partly (F4) | `pos/allocate.ts`; mutations M1 (bin order reversed) and M2 (FEFO reversed) are caught by core and db tests |
| K-POS-001 | Refund limits, pro rata, half up | yes | `pos/refund.ts`; mutation M4 (exact remainder removed) is caught by core |
| K-POS-001 | Z totals | yes | `pos/closing.ts`; mutation M3 (change not deducted) is caught by core and db |
| K-ANA-003 | ≥ 60 vectors, ≥ 250-ticket day, no floats | yes | 87 cases (25 error cases); 276 tickets, 11 refunds; a Python scan found 0 floats in both fixtures |
| K-DSY-006 / K-DSY-008 | M0 F3/F4/F6, cheque, tile stock states, new components with stories and INDEX rows | yes, with F9 | INDEX rows for DiscountDialog, HeldTicketList and RefundSelector; DS tests 325 |
| K-PLT-015 | Ports, simulators, weight passes through untouched | yes | `packages/db/src/devices/simulators.test.ts`; `useScale.ts` and `WeighPanel.tsx` pass `reading.grams` straight through |
| K-PLT-016 | CI nits F7 to F9 | yes | `ae30e81` |
| K-POS-002 | Commands, per-device numbering, held drafts, `sales_day.json` replay with zero gap, 50-line sale < 500 ms, 4 h offline | yes, with F2, F3 | `pos-commands.test.ts`, `sales-day.test.ts`, `perf.test.ts`, `apps/server/src/offline-day.integration.test.ts` (memory and PostgreSQL) |
| K-POS-003 | Every sales mode, discounts, hold and resume, out of stock, payments, refund, Z, manual price | yes | `SaleScreen.test.tsx`, `PosScreens.test.tsx` |
| K-POS-003 | Property test « the grid does not change while a ticket is open » | **no** (F5) | The test passes with the freeze removed |
| K-POS-004 | Replayed day, 4 h offline, budgets | yes | Reproduced, see the table above |
| K-PLT-024 to K-PLT-029, K-RCV-008, K-POS-006, K-POS-007 | As listed in the plan | yes, except K-PLT-028/F1 | K-PLT-028 introduced `test-support.ts`, which breaks the build |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | Each POS command is one `emit` (`pos-commands.ts:362, 375, 476, 502, 517, 571`). `invariants.test.ts` covers it. On PostgreSQL, `migrations/0001_events.sql` adds BEFORE UPDATE/DELETE/TRUNCATE triggers and REVOKE ALL FROM PUBLIC; `postgres.test.ts:28` exercises them. The chain verifies on the server after the offline day (`offline-day.integration.test.ts:134-157`). The `kilo_app` role is still a deployment gate (see the questions). |
| 2 | Sale never waits on the network | ok | `completeSale` appends locally; the e2e M2 (b) validates sales for 4 simulated hours offline. |
| 3 | Frozen price snapshots | ok | Lines carry `priceSnapshotId` and the frozen unit price. The test « numbers tickets … freezes prices » covers it, and the print view renders only `buildTicketDocument(sale)`. |
| 4 | Scale weight unmodified | ok | `line.ts:122-137` copies `grossGrams` as it is. `WeighPanel.tsx:66-76` sends `latest.current.grams` only when the reading is stable. `ScaleReadout` formats by integer division. |
| 5 | Rounding up, margin at or above target | not applicable | M2 has manual prices only (`setManualPrice`, origin `manual`, no rounding and no margin check), as planned. The rounding engine comes in M3. |
| 6 | FEFO allocation, bulk bin lot | violated in an edge case (F4) | FEFO and latest-fill order are correct and tested. A bin shortfall is booked to the oldest lot, not to the lot of the latest fill. |
| 7 | No grid reorder during open ticket | ok in code, untested (F5) | `SaleScreen.tsx:98-103` freezes the order. Its test does not detect the freeze being removed. |
| 8 | No out-of-stock product in a top slot | not applicable | The dynamic zone comes in M4; there is only a slot (`dynamic-slot`). Out-of-stock tiles are greyed and need a Dialog to sell. |
| 9 | Lot and expiry required for packaged goods | ok | The M1 e2e (b) still passes; receiving in M2 only adds the pack confirmation (R2-7). |
| 10 | No deletion path, no customer data | ok | Pairing codes are consumed and tokens revoked by an UPDATE stamp. Held drafts are deleted on resume, but by plan decision they are not business data. `cashierId` is staff, not customer data. |

## M1 round-2 minors carried into M2

| Item | Status | Evidence |
| --- | --- | --- |
| R2-1 bin lot by fill time | closed | `state.ts` `placeFill`; `bin-lot-order.test.ts` (both arrival orders, live and rebuilt) |
| R2-2 incremental IndexedDB, warm projection | closed | `indexeddb-incremental.test.ts` (read counts, type index, cached projection, version mismatch) |
| R2-3 trustProxy and revoke | closed | `app.ts` `parseTrustProxy`, `/admin/devices/:deviceId/revoke`; `admin.test.ts`; revocation persists in PostgreSQL |
| R2-4 identity next to the events | closed | `identity.ts` `reconcileIdentity` never adopts the identity of a stored event; `identity.test.ts` |
| R2-5 ownership edges | closed | `@kilo/server` is a desktop devDependency (`1ec8dbb`) |
| R2-6 process | closed | STATUS and briefs updated. STATUS says "checks green", but the build fails (F1) |
| R2-7 pack size for a new supplier | closed | `SupplierReferenceForm.tsx`, `ReceivingScreen.test.tsx` |

## Findings

### F1 [BLOCKER] The server no longer builds: `pnpm build`, `pnpm --filter @kilo/server pair` and `dev` fail

- Where: `apps/server/src/test-support.ts:5-7` (extensionless relative imports); `apps/server/tsconfig.build.json` (excludes only `src/**/*.test.ts`).
- Reproduction: `pnpm build`, or `cd apps/server && pnpm run pair`.
- Expected: exit 0. Under the "online only" decision a register must pair before first use, and `pair` is the documented way to issue a code (K-PLT-026, `apps/server/README.md`).
- Actual: `error TS2835: Relative import paths need explicit file extensions … Did you mean './migrate.js'?`, and the same for `./postgres-repository.js` and `./repository.js`. Exit 2. `test-support.ts` is a test helper (it imports `vitest`), so even with the extensions fixed it would be compiled into `dist/`. CI never runs the server build, so the regression was invisible. K-PLT-028 introduced it.

### F2 [MAJOR, FISCAL risk] A Z that was not done on its day can never be done from the UI, and later business days shift by one

- Where: `apps/desktop/src/features/pos/ClosingScreen.tsx:33,66` (always closes `businessDayAt(now)`); `packages/db/src/kilo/pos-commands.ts:555-567` (an explicit `day` skips the "already closed / nothing happened" guard and accepts any date); `packages/db/src/kilo/day.ts:10-14`.
- Reproduction (reviewer probe, same calls as the UI):
  1. Sell 2 tickets on 2026-03-10 and do no Z.
  2. At 2026-03-11 07:00Z, `closeDay(0, 0, businessDayAt(state, 'D', now))`.
  3. Sell again at 2026-03-11 10:00Z.
- Expected: the register proposes the Z of 2026-03-10, the oldest day with unclosed activity, before any later Z. Sales made on 2026-03-11 belong to business day 2026-03-11.
- Actual:
  - A Z with 0 sales is written for 2026-03-11.
  - The sale at 2026-03-11 10:00Z gets `businessDay` 2026-03-12, and that evening the screen proposes to close 2026-03-12.
  - The two sales of 2026-03-10 are in no Z, and no screen can reach them.
  - Through the API, `closeDay(0, 0, '2027-01-01')` is accepted, and the next sale is numbered for 2027-01-02. A past day can still be closed after that.

  Forgetting a Z is routine in a small shop, so the fiscal day labels drift until a calendar day passes with no sale.

### F3 [MAJOR] A price-embedded label on a product sold by the kilo removes 1 000 g of stock whatever its weight

- Where: `packages/db/src/kilo/pos-commands.ts:206-211` (`amountOnly` lines get `quantity: 1000`, `unit: 'piece'`) and `:312-318` (that quantity is allocated from the lots).
- Reproduction (reviewer probe): a product `tom` with saleUnit kg, lot `tom1` holding 5 000 g, price 4,00 €/kg. Run `completeSale` with `{ kind: 'label_price', productId: 'tom', amountMicros: 1_200_000 }`.
- Expected: about 300 g drawn from `tom1`, the label's value divided by the price per kg, or another rule the human picks. Spec: « toute vente consomme un lot ».
- Actual: the line is recorded as `unit: 'piece', quantity: 1000`, the allocation is `tom1: 1000`, and the lot drops to 4 000 g. Price-embedded labels (the default EAN-13 layout) are mostly used on cut cheese and weighed produce sold by the kilo, so stock and DLC alerts drift on every such sale. The fixture does not catch this because it models its label-price products as pieces (`analytics/src/kilo_analytics/sales_day.py:50-51`). The refund restock window (`pos-commands.ts:446-456`) inherits the same 1 000 units.

### F4 [MAJOR] A bulk-bin shortfall is booked to the oldest lot, not to the lot of the latest fill (invariant 6)

- Where: `packages/core/src/pos/allocate.ts:77-81` (the shortfall goes to `order[order.length - 1]`, which for a bin is the oldest-filled or never-filled lot).
- Reproduction (reviewer probe):
  1. Bin BIN1 is filled with `riz1` (1 000 g) on day 1, then with `riz2` (1 000 g) on day 2.
  2. Sell 3 000 g of `riz`.
- Expected: the quantity beyond theoretical stock goes to `riz2`, the lot of the latest bin fill. Bin theoretical stock is often wrong, which is the reason the sale is allowed at all.
- Actual: `[{ riz2: 1000 }, { riz1: 2000, oversold: true }]`. 1 000 g is booked to `riz1`, whose bin presence was closed when `riz2` was filled. A recall of `riz2` would miss those sales. The plan's default « the last lot in FEFO order » fits packaged goods. For bins it contradicts invariant 6 and the spec (« Pour le vrac, la vente puise dans le lot du dernier remplissage du bac »).

### F5 [MAJOR] The invariant 7 property test passes with the freeze removed

- Where: `apps/desktop/src/features/pos/SaleScreen.test.tsx:437-468`; the logic under test is `SaleScreen.tsx:103`.
- Reproduction: in a scratch copy, change `stableOrder(open ? frozen : null, naturalIds)` to `stableOrder(null, naturalIds)` and run `vitest run src/features/pos`. All 47 tests still pass.
- Expected: the test the brief asks for fails when the grid can reorder during an open ticket.
- Actual: the test only changes prices, which never affect the alphabetical order. It adds a product « Aaa nouveau » but never prices it, so the filter on `!!i.price` (`SaleScreen.tsx:348-350`) hides it. Nothing in the test can move a tile. The pure `stableOrder` test in `model.test.ts` does not cover the wiring in the screen.

### F6 [MINOR] The Retours screen shows one refund amount and records another

- Where: `apps/desktop/src/features/pos/ReturnsScreen.tsx:183-185`.
- Detail: the selector's total is `unitCents × quantity` with `unitCents = floor((2·paid/10 000 + sold) / (2·sold))`. That is float division, though it is exact for realistic sizes. The recorded amount is `computeRefund`, pro rata half up on the quantity. For a line of 3 pieces paid 10,00 €, refunding 2 shows 6,66 € and records 6,67 €. The confirmation toast then shows the right amount. Fix: display `computeRefund` (or a db query) for the current selection.

### F7 [MINOR] The ticket engine accepts amounts the UI cannot produce

- Where: `packages/core/src/pos/line.ts:80-84` and `packages/core/src/pos/ticket.ts:249`; `line.ts:94`.
- Reproduction (reviewer probe):
  - A ticket amount discount of 1 005 000 µ€ is recorded as `discounts[].amountMicros = 1005000`, but only 1,00 € is applied. Subtotal 9,99, total 8,99: the recorded discount and the totals no longer reconcile.
  - A free line with `vatBps: 99999` is accepted.
  - A unit line of 1 milli-unit is accepted with a total of 0,00 €.
- Expected: amount discounts and free amounts are whole cents, and the VAT rate comes from an allowed set (or at most 10 000 bps).

### F8 [MINOR] Hard-coded UI strings and a local reimplementation of `formatGrams`

- Where:
  - `SaleScreen.tsx:368` (`'pièce'`), `:389` and `:396` (`kg × …/kg`);
  - `TicketPrintView.tsx:37` (`` `${p.method} : …` ``);
  - `WeighPanel.tsx:93` (`'0,000 kg'`), and `:97`, which formats grams by hand when the design system exports `formatGrams`.
- Expected: i18n keys, and the indexed helper.

### F9 [MINOR] New design-system CSS uses raw type sizes instead of tokens

- Where: `packages/design-system/src/styles/kilo.css`, the new rules `.kl-held__row b, .kl-refund__row b { font-size:18px; line-height:24px }` and `… output { font-size:18px }`.
- Expected: `var(--text-body-lg)` or the `body-lg` class (RULES R-E2 and R-M1; the legacy-literal exception covers only hand-off rules).

### F10 [MINOR, FISCAL risk] The printed ticket has no date, time or VAT breakdown

- Where: `apps/desktop/src/features/pos/TicketPrintView.tsx:17-45`. `TicketDocument` carries `issuedAt` and `vat` (`model.ts` `buildTicketDocument`), but the view renders neither. It also uses `key={p.method}`, which duplicates when a split has two payments of the same method.
- The content of a French receipt is a fiscal matter for the human (see the questions).

### F11 [MINOR] The scale simulator is reachable in production builds with `?sim=1`

- Where: `apps/desktop/src/features/pos/ScaleSimulator.tsx:7-13`. With no scale driver yet, `SimulatedScale` is the production scale, so anyone who adds `?sim=1` can type any weight. That is acceptable before the hardware choice. It must be closed before a pilot with a certified scale (metrology).

### F12 [MINOR, FISCAL risk] An open or resumed ticket that is lost to a crash or reload leaves no trace

- Where: the open draft lives only in React state (`SaleScreen.tsx:69`), and `DraftStore.resume` deletes the held copy (`packages/db/src/drafts.ts:83-89`). Only an explicit abandon writes `sale.abandoned`. The human decision on recording abandoned tickets may want to cover this case (see the questions).

### F13 [NIT]

- `STATUS.md` says "checks green" while `pnpm build` fails.
- `currentSnapshot` falls back to the earliest snapshot when every snapshot starts in the future (`state.ts`, `currentSnapshot`). A price meant for tomorrow would then sell today.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-030 | backend-builder | sonnet | F1 | `pnpm build` and `cd apps/server && pnpm run build` exit 0. `test-support.ts` is excluded from `tsconfig.build.json` (or moved), its imports use `.js`, and `dist/` contains no file that imports `vitest`. `pnpm --filter @kilo/server test` stays at 185 with PostgreSQL |
| K-PLT-031 | build-agent | haiku | F1 (regression guard) | `.github/workflows/ci.yml` `checks` job runs `pnpm -r build` (or at least `pnpm --filter @kilo/server build`); `actionlint` passes |
| K-POS-008 | backend-builder | sonnet | F3 | `pnpm --filter @kilo/db test`: a new test sells a `label_price` line on a kg product and expects the allocation and the stock move in grams under the chosen rule (default: `round_half_up(amount × 1000 / pricePerKg)` from the snapshot in force, line `unit: 'kg'`; with no snapshot, the line is recorded unallocated and flagged). The refund restock follows the same quantity |
| K-POS-009 | backend-builder | sonnet | F4 | `pnpm --filter @kilo/core test` and `@kilo/db test`: with `fromBulkBin`, the shortfall goes to the lot of the latest fill (the first in draw order), and a test with two fills and an oversold sale expects `oversold` on that lot |
| K-POS-010 | backend-builder, then frontend-builder | sonnet | F2 (after the human answers question 1) | `pnpm --filter @kilo/db test`: `closeDay` refuses a day later than the current business day, and refuses a day when an earlier day of this device has unclosed activity. A query returns the oldest unclosed day. `pnpm --filter @kilo/desktop test`: ClosingScreen proposes the oldest unclosed day, and a test reproduces the forgotten-Z scenario above, expecting the 2 sales in the Z of 2026-03-10 and the next sale on business day 2026-03-11 |
| K-POS-011 | frontend-builder | sonnet | F5 (and F6, F8 in the same task) | `pnpm --filter @kilo/desktop test`: the grid property test prices a new product (or renames one) so that it would sort first, and fails on the mutation `stableOrder(null, naturalIds)` (the builder shows the failing run in the report). Retours shows the amount `computeRefund` will record. The listed strings go through i18n keys and `formatGrams` |

F7, F9 and F10 to F13 do not block. Fold them into the next task of each owner: core for F7, design-system-agent for F9, frontend for F10 and F12 once the human has answered.

## Probes run

The probes are scratch Vitest files outside the repository (`/tmp/claude-0/s/018977975287/scratchpad/probe/*.probe.ts`) that import the repository sources through aliases.

- Refunds: a sale with mixed VAT (5,5 % and 20 %), a 10 % ticket discount, a weighed line and 3 pieces, refunded in 5 parts over cash, card and cheque. The refunds sum to exactly the sale total (22,44 €), a further refund is rejected (`quantity_exceeds_sold`), and the Z nets every VAT rate to 0 and gives the right cash, card and cheque nets.
- Payments: `voucher` rejected, card overpayment rejected (`overpayment_non_cash`), negative partial rejected.
- Label price on a kg product: F3.
- Sub-cent amount discount, VAT 99999 bps, zero-total line: F7.
- Explicit future and past Z, and a forgotten Z closed the next morning: F2.
- Paris midnight: a sale at 22:59Z is on 2026-03-10, number 1; a sale at 23:01Z is on 2026-03-11, number 1. Correct.
- Bin shortfall: F4.
- Traceability: after a sale and a restocked partial refund, `traceLot('pk1')` lists the sale (2 000) and the return adjustment (1 000), with 2 000 remaining. From a sale, `ticket(id).sale.lines[].allocations` gives the lot, and the lot gives the supplier reference.
- Mutation testing in a scratch copy (`/tmp/claude-0/s/018977975287/scratchpad/mut`):

  | Mutation | Core | db |
  | --- | --- | --- |
  | M1 bin order reversed | 1 failure | 3 failures |
  | M2 FEFO reversed | 2 failures | 5 failures |
  | M3 change not deducted in Z | 1 failure | 1 failure |
  | M4 exact refund remainder removed | 1 failure | 0 failures |
  | M5 weight total truncated instead of half up | 8 failures | 1 failure |
  | M6 grid freeze removed (`SaleScreen.tsx`) | desktop: 0 failures (F5) | |
  | M7 stable-weight guard removed (`WeighPanel.tsx`) | desktop: 0 failures | |

  M7 survives because the `ScaleReadout` component already disables Ajouter unless the reading is stable, so the guard is redundant rather than untested at the component level.
- Design-system grep of `apps/desktop/src` (excluding tests):
  - no hex or rgb colours, no px literals, no `style=`;
  - no raw `button`, `input`, `select`, `textarea`, `table` or `dialog` elements;
  - typography is applied with type-scale classes on `small`, `b`, `h1` and `h2`, as allowed by R-E2.
- i18n:
  - all 422 static `t('…')` keys in `apps/desktop/src` exist in `fr.ts`; the one absent key, `does.not.exist`, comes from a test;
  - every `KiloError` code thrown in `packages/db` has an `error.<code>` key;
  - the dynamic keys `pos.discount.err.*`, `pos.method.*` and `pos.err.ticket_error.*` are present.
- Ownership: each task commit stays inside its owner's paths. Build-agent edits to `docs/harness/CI.md` were planned (K-PLT-026, K-PLT-027 and K-PLT-029). The `docs/reviews/m0-foundations-*` files that `git diff origin/main HEAD` shows as deleted are additions made on `main` after the merge base, not deletions by this branch.
- No new third-party dependency beyond `pg`, which the human approved.

## Open questions for the human

1. **FISCAL, Z of a forgotten day (F2).** When the Z of day D was not done, should the register (a) require the Z of D before the first sale of D+1, (b) allow it later and keep D+1 sales on D+1, or (c) close D automatically at the first event of D+1? Proposed default for K-POS-010: (b). Closing screen proposes the oldest unclosed day, `closeDay` refuses future days and refuses a day while an earlier one with activity is open. Only the Z closes a business day.
2. **FISCAL, receipt content (F10).** Must the printed ticket show the date and time, the VAT per rate and the store's legal mentions now, or with the certification work?
3. **FISCAL, numbering.** Ticket numbers restart at 1 every business day per device (default applied). NF525-style audits usually expect an unbroken sequence per register; the `day.closed` head hash gives the chain, but the visible number resets. Confirm the default.
4. **FISCAL, lost open tickets (F12).** Should a ticket open at a crash or reload be recorded (for example by persisting the open draft and writing `sale.abandoned` at the next start)?
5. **Label price on kg products (F3).** Confirm the default: grams = label amount ÷ snapshot price per kg, half up, with no snapshot the line is recorded unallocated and flagged for a stock check.
6. **Bin shortfall (F4).** Confirm that for bins the shortfall goes to the lot of the latest fill (the plan default named only FEFO order).
7. **Deployment.** The `kilo_app` role must exist before the first migration, otherwise the server connects as the table owner, which can disable the append-only triggers. This was already raised by K-PLT-028.
8. **Fractional pieces** (open question carried over from the plan): still whole pieces only, and a half item is sold by weight.
