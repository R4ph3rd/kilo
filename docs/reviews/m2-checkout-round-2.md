# Review: m2-checkout, round 2

- Reviewer: reviewer (opus)
- Branch: kilo/m2-checkout against origin/main (4118771)
- Commit reviewed: 49436f4 (round 1 fixes: `0a2b9de..49436f4`)
- Date: 2026-12-15

## Verdict

CHANGES_REQUESTED

All thirteen round 1 findings are closed, and the reviewer's probes and mutations confirm each fix. Three new MAJOR findings come from the round 1 fix code, each reproduced by a probe:
- A Z can still close a business day that has not started on the calendar. That brings back the one-day label drift of round 1 F2 in a narrower case.
- A second change to a new ticket before the first open-slot save returns writes "interrupted" `sale.abandoned` events for a ticket that is still open and is then sold under the same id.
- A price-embedded label on a kg product prints a derived weight on the customer receipt, a weight the scale never measured.

## Verification run by the reviewer

All runs were on 49436f4, with `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test` after `scripts/dev-postgres.sh`.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm build` | pass | Server included. `apps/server/dist` has no file that imports `vitest` |
| `node apps/server/dist/pair.js` | pass | Prints its usage. The script builds and runs |
| `actionlint .github/workflows/ci.yml` | pass | New `Server build` step in `checks` |
| `pnpm test` | pass | core 270, design-system 330, db 269 + 1 skipped (pre-existing M1 synthetic-year test), server 185 (PostgreSQL suites ran), desktop 174 |
| `cd analytics && uv run pytest -q` | pass | 129 passed |
| `pnpm e2e --trace off` | pass | 14 passed. M2 (a): 34 tickets, 4 refunds, cash gap 0, `abandonedCount` 0. M2 (b): pending 3, 6, 9, 12, then every event received once. M2 (c): add-line p95 7.2 ms (budget 300), validation 180.3 ms (budget 3000) |
| Production web build (`vite build` without `VITE_KILO_SIM`) | pass | The simulator and the test hook are compiled in, but they are gated by `{…}.VITE_KILO_SIM === '1'`, which is false at runtime, so `?sim=1` cannot enable them |

The figures in the test report (`docs/reviews/m2-checkout-test.md`) match these reruns.

## Round 1 findings

| Finding | Status | Evidence |
| --- | --- | --- |
| F1 server build | closed | `pnpm build` exits 0. `tsconfig.build.json` excludes `src/test-support.ts`, and its imports use `.js`. CI builds the server (`ci.yml`, step `Server build`) |
| F2 forgotten Z | closed for the reported scenario (see R2-F1 for a remaining case) | Probe P1: 2 sales on 03-10 and no Z. At 03-11 07:00Z the proposed and closed day is 03-10 (2 sales). A sale at 03-11 10:00Z is on 03-11, ticket 3. That evening 03-11 is proposed. `PosScreens.test.tsx` « proposes the oldest unclosed day » drives the screen. Mutations M11 (no `earlier_day_unclosed` guard) and M13 (default to the current day) are caught by db |
| F3 label price on a kg product | closed | Probe P6: 1,20 € at 4,00 €/kg draws 300 g from `tom1` (5 000 → 4 700), line `unit: 'kg'`, `quantityDerived: true`. A refund with restock puts back 300 g. M9 (truncation instead of half up) is caught by core. M10 (quantity 1 000 again) is caught by db. See R2-F3 for the receipt |
| F4 bin shortfall | closed | `allocate.ts:79`. M8 (back to the last lot) is caught by core and db |
| F5 grid-freeze test | closed | The round 1 mutation `stableOrder(null, naturalIds)` now fails « the grid does not reorder and the pinned zone does not move while a ticket is open » (1 failed / 31) |
| F6 refund display | closed | `ReturnsScreen.tsx` `refundAmountOf` calls `computeRefund`. `PosScreens.test.tsx`: 2 of 3 pieces paid 10,00 € shows and records 6,67 €. M23 (old unit-amount display) is caught by desktop |
| F7 engine guards | closed | Sub-cent amounts and discounts are rejected (`invalid_amount`, `invalid_discount`), and VAT above 10 000 bps is rejected. Zero-total lines stay valid (orchestrator decision). M24 is caught by core |
| F8 strings, `formatGrams` | closed | No hard-coded strings left at the cited lines. `WeighPanel` uses `formatGrams` |
| F9 DS type sizes | closed | `kilo.css:177,179` use `font: var(--text-body-lg)` (token `500 18px/26px`) |
| F10 receipt content | closed, with R2-F3 and R2-F5 | `TicketPrintView.tsx` shows the address, SIRET, VAT number, date and time (Europe/Paris), a VAT table per rate, and the footer, with index keys on payments. M22 (VAT rows removed) is caught by desktop |
| F11 simulator in production | closed | See the production-build row above. M20 (gate forced on) is caught by desktop |
| F12 lost open tickets | closed, with R2-F2 and R2-F6 | Probe P5: recovery writes one `sale.abandoned` (`interrupted`). A second recovery writes nothing. A crash between the write and `clearOpen` writes nothing more. A ticket already sold writes nothing. M15 (no idempotency) is caught by db |
| F13 snapshot fallback, STATUS | snapshot closed, STATUS still stale (R2-F8) | `state.ts` `currentSnapshot` returns null. M21 is caught by db |

## Acceptance criteria (round 1 fix tasks)

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-030 | Build exits 0, no `vitest` in `dist/` | yes | See above |
| K-PLT-031 | CI builds the server, actionlint passes | yes | `ci.yml:45-46` |
| K-POS-008 | Grams derived from the label, flagged when there is no snapshot, refund follows | yes | P6, `pos-commands.test.ts`, M9, M10 |
| K-POS-009 | Bin shortfall on the latest fill, F7 guards | yes | M8, M24 |
| K-POS-010 | Oldest unclosed day proposed, future and out-of-order days refused, unbroken numbering | partly (R2-F1, R2-F4) | P1 and P4: numbers 1, 2, 3 across a Z; a replay from the log gives next = 4; another device starts at 1. M14 (per-day numbering) fails 6 db tests |
| K-POS-011 | Real invariant 7 test, refund display, i18n, simulator gate | yes | M6, M23, M20 |
| K-POS-012 / K-POS-015 | Receipt with date, VAT per rate and legal mentions from settings | yes, with R2-F3 and R2-F5 | `receipt.test.tsx`, M22 |
| K-POS-014 / K-POS-016 / K-PLT-032 | Open ticket persisted, recovered exactly once, kept across screens, never overwritten | partly (R2-F2) | P5. M15, M16, M17 and M18 are caught. The race in R2-F2 is not covered |
| K-DSY-009 / K-DSY-010 | Type tokens; `amountOf` and `labels` documented in INDEX with stories and tests | yes | `INDEX.md` RefundSelector row, 330 DS tests |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | New writes are events only (`sale.abandoned` with reason `interrupted`, `settings.changed` for the legal mentions). The open-ticket slot and held drafts are working state outside the log (plan decision). The chain verifies on the server after the offline day (`offline-day.integration.test.ts`, memory and PostgreSQL). The PostgreSQL triggers are unchanged. R2-F2 records contradictory facts, but it rewrites nothing |
| 2 | Sale never waits on the network | ok | Recovery and the open-slot persistence are local IndexedDB calls, queued off the input path (`SaleScreen.tsx:101-159`). M2 (b) passes |
| 3 | Frozen price snapshots | ok | The receipt renders only `buildTicketDocument(sale)`. A future snapshot is no longer used as the fallback price (M21) |
| 4 | Scale weight unmodified | ok in storage, at risk on paper (R2-F3) | `line.ts` is unchanged for weight lines. The derived grams of a label-price line are flagged `quantityDerived`, but the receipt prints them as a weight |
| 5 | Rounding up, margin at or above target | not applicable | Manual prices only in M2. The rounding engine comes in M3 |
| 6 | FEFO allocation, bulk bin lot | ok | F4 fixed. M1, M2 and M8 are caught |
| 7 | No grid reorder during open ticket | ok | The test now fails on the round 1 mutation |
| 8 | No out-of-stock product in a top slot | not applicable | The dynamic zone comes in M4 |
| 9 | Lot and expiry required for packaged goods | ok | M1 e2e (b) passes |
| 10 | No deletion path, no customer data | ok | `clearOpen` and `resume` delete working drafts only. Store mentions are store data, not customer data |

## Findings

### R2-F1 [MAJOR, FISCAL] A Z can close a business day that has not started on the calendar, and the next day's sales then shift by one day

- Where: `packages/db/src/kilo/pos-commands.ts:603-616`. « Future » is measured against `businessDayAt` (`day.ts:11-15`), which has already moved past the closed day, not against the Paris calendar day. `ClosingScreen.tsx:37` proposes that day.
- Reproduction (probe P2b, same calls as the closing screen):
  1. Sell on 2026-03-10, and do the Z at 18:00Z.
  2. A late customer: sell at 18:30Z. The sale is labelled 2026-03-11, which is correct because 03-10 is closed.
  3. At 19:00Z, do a Z again.
- Expected: per the human decision, « future days are refused » and « the next day's sales stay on their own day ». The second Z is refused, because 2026-03-11 has not started, and the late sale goes into the Z of 03-11, done on the evening of 03-11.
- Actual:
  - The second Z closes 2026-03-11 on calendar day 2026-03-10.
  - Every sale made on calendar day 03-11 is labelled 2026-03-12, and the evening of 03-11 proposes the Z of 03-12. This is the round 1 F2 drift.
  - Variant P2: the next morning, the screen proposes 03-11 with the late sale and no « Z non fait » banner, because the day is not earlier than the current business day. A morning Z of it has the same effect.
- Note: M12 (removing the `target > current` check) breaks no test, because `target > oldest` already rejects the same days. The only difference is the error code.

### R2-F2 [MAJOR, FISCAL] A second change before the first open-slot save returns records the open ticket as abandoned, and the sale then reuses its id

- Where:
  - `apps/desktop/src/features/pos/SaleScreen.tsx:147-157`. Every new ticket is id-less until the first `saveOpen` resolves. A snapshot taken before that point compares `slot.id !== snapshot.id` (always true for an id-less snapshot), abandons the slot ticket as `interrupted`, then saves under a fresh id. The next snapshot, which has the first id, abandons that second slot as well.
  - `packages/db/src/kilo/pos-commands.ts:300-326` (`abandon` is not idempotent per `ticketId`) and `:341` (`completeSale` checks `salesById` only, not abandoned ids).
- Reproduction (desktop probe in a scratch copy): wrap `rig.drafts.saveOpen` with a 5 ms delay, click the Lentilles tile twice back to back, then pay.
  - Result: 2 `sale.abandoned` events (`interrupted`, 1 line each) and 1 `sale.completed`. The sale id equals the `ticketId` of the first abandoned event.
  - With a 0 ms delay: 0 events.
  - Core probe P5: `completeSale({ id: 'T1' })` succeeds after `T1` was recorded as abandoned. `abandonTicket` with the same id twice writes 2 events.
- Expected: one ticket, one outcome. `sale.abandoned` is written exactly once, and only for a ticket that is really lost.
- Actual: the Z counts phantom abandoned tickets, and the log holds a ticket id that is both abandoned and sold. In real Chromium at scanner pace (20 scans), the reviewer saw 0 phantom events. The window is the IndexedDB latency of `loadOpen` plus `put`. It grows on a slow or busy disk, and two quick taps on the same tile can land inside it. No test covers it: every SaleScreen test uses an instant `MemoryDraftStore`.

### R2-F3 [MAJOR] The receipt prints a derived weight for a price-embedded label on a kg product

- Where: `apps/desktop/src/features/pos/model.ts:318` (`l.unit === 'kg' ? { grams: grams(l.quantity) }`). K-POS-008 changed these lines to `unit: 'kg'` with grams derived from the label amount (`pos-commands.ts:218-238`).
- Reproduction (desktop probe): price tomatoes at 4,00 €/kg, sell a `label_price` line of 1,19 €, then call `buildTicketDocument`.
- Expected: the receipt shows the label line without a weight (or as one label), because the core type says the quantity is « a stock estimate … NOT a scale reading (invariant 4) ». With no snapshot the stock quantity is 0 and flagged.
- Actual: the line prints `0,298 kg`, a weight no scale measured, which can differ from the weight on the scale-printed label. It prints `0 kg` when there is no snapshot. In round 1 the same line printed « 1 pièce ».

### R2-F4 [MINOR] `closeDay` with an explicit day accepts empty past days and impossible dates

- Where: `pos-commands.ts:606` (format check only, no calendar check, no lower bound).
- Reproduction (probe P3): `closeDay(0, 0, '2020-01-01')`, `'2026-03-09'` and `'2026-02-30'` each write a `day.closed` with 0 sales.
- Only the API can do this: the screen always passes the proposed day. Expected: refuse invalid dates, and refuse days with no activity earlier than the oldest unclosed day.

### R2-F5 [MINOR] With no legal mentions set, the receipt has an empty store name and nothing warns at the till

- Where: `model.ts:305`. The previous fallback, `t('app.store')`, was removed. The missing-mentions warning appears only in Réglages (`StoreMentions.tsx`).
- Detail: the probe document has header `{"name":"","addressLines":[]}`. Receipts print without a store name or legal mentions until a manager opens Réglages. SIRET and VAT number are free text with no format check.

### R2-F6 [MINOR, FISCAL] Details of the lost-ticket record

- `abandon` dates a recovered ticket with the recovery time (`pos-commands.ts:317`) and prices it with the snapshots in force at recovery. It does not use `OpenTicket.openedAt`, so a ticket lost on D is counted in the Z of D+1, possibly with different prices.
- `dropHeld` (`SaleScreen.tsx:363-368`) removes the held draft before it writes the abandon event. A crash in between loses the held ticket with no trace.
- Persistence failures are silent (`SaleScreen.tsx:158`, `.catch(() => undefined)`). If IndexedDB fails, the cashier is not told that the open ticket is unprotected.

### R2-F7 [MINOR] i18n and error mapping

- `error.open_ticket_conflict` is missing from `fr.ts`. It is the only `KiloError` code without a key.
- `ClosingScreen.tsx:78` maps every `invalid_input` to « Ce jour est postérieur à la journée en cours », including errors about the cash amounts.

### R2-F8 [NIT]

- `packages/core/src/pos/draft.ts:47` still says the draft id is « not the sale id ». It now is the sale id.
- `docs/harness/STATUS.md:5` still says « 1dfff03, checks green, in review ».
- The simulator gate reads `import.meta.env['VITE_KILO_SIM']`, so Vite does not replace it statically. The dead code ships, although it cannot be enabled.
- The round 1 fix tasks have no brief files in `docs/plans/m2-checkout/briefs/`. Their acceptance criteria live only in the review and in the plan table.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-POS-017 | backend-builder, then frontend-builder | sonnet | R2-F1, R2-F4 | `pnpm --filter @kilo/db test`: `closeDay` refuses a day later than `parisDay(now)`, an impossible date, and an empty day earlier than the oldest unclosed day. A test reproduces P2b: Z, a late sale, then a second Z the same evening is refused, and the next calendar day's sales keep their own day. `pnpm --filter @kilo/desktop test`: when the proposed day is after today, the closing screen says when the next Z is due and does not offer to close |
| K-POS-018 | frontend-builder, then backend-builder | sonnet | R2-F2 (and the `dropHeld` window in R2-F6) | `pnpm --filter @kilo/desktop test`: a SaleScreen test with a `DraftStore` whose `saveOpen` and `loadOpen` take ≥ 20 ms, and two adds without waiting, ends with 0 `sale.abandoned` events and 1 sale. Suggested fix: the ticket gets its id synchronously when it opens. `pnpm --filter @kilo/db test`: `abandonTicket` for an id already abandoned or sold writes nothing, and `completeSale` for an abandoned id is rejected (`duplicate_ticket`) |
| K-POS-019 | frontend-builder | sonnet | R2-F3 (and R2-F5) | `pnpm --filter @kilo/desktop test`: `buildTicketDocument` for a `label_price` line on a kg product (with `quantityDerived`, or `stockFlag`) prints no weight. With no store name set, the header falls back to the app store name and the sale screen shows a manager warning |

R2-F6 (dating by `openedAt`), R2-F7 and R2-F8 do not block. Fold them into the next task of each owner.

## Probes run

The probes are scratch Vitest and Playwright files outside the repository, in `/tmp/claude-0/s/018977975287/scratchpad/r2probe/` and `/tmp/claude-0/s/018977975287/scratchpad/mut2/`, an export of 49436f4.

- P1, forgotten Z: closed (see the F2 row above).
- P2 and P2b, Z then a late sale: R2-F1.
- P3, explicit days: R2-F4. `'9999-99-99'` is rejected as `invalid_input`.
- P4, numbering: 1, 2, 3 across a Z with an abandoned ticket in between. A fresh `createKilo` on the same log gives next = 4. Device E starts at 1.
- P5, recovery:
  - one event, then nothing on a second recovery, after a crash between the write and the clear, or for a sold ticket;
  - a second `completeSale` with the same id gives `duplicate_ticket`, and a second `saveOpen` of a new ticket gives `open_ticket_conflict`;
  - a role without `sell` makes recovery throw `forbidden` and keeps the slot. The sale screen then resumes it, so the ticket is not lost.
- P6, label price on a kg product: 300 g allocated, restock 300 g, a sub-cent label amount is rejected (`ticket_error` / `invalid_amount`).
- Open-slot race: 0 ms delay gives 0 phantom events, 5 ms and 15 ms give 2. Real Chromium, 20 scans like M2 (c): 0.
- Receipt document of a label-price kg line: R2-F3 and R2-F5.
- Mutations (scratch copy):

  | Mutation | core | db | desktop |
  | --- | --- | --- | --- |
  | M6 grid freeze removed | | | 1 failure |
  | M8 bin shortfall to the last lot | 1 failure | 1 failure | |
  | M9 label grams truncated | 2 failures | 0 | |
  | M10 label kg quantity 1 000 | | 2 failures | |
  | M11 no `earlier_day_unclosed` | | 1 failure | 0 |
  | M12 no future-day check | | 0 (redundant, see R2-F1 note) | |
  | M13 Z defaults to the current day | | 1 failure | 0 (the screen passes the day) |
  | M14 numbering per day | | 6 failures | 0 |
  | M15 recovery not idempotent | | 4 failures | 0 |
  | M16 no `duplicate_ticket` | | 1 failure | 0 |
  | M17 sale id ignores the draft id | | 3 failures | 1 failure |
  | M18 no `open_ticket_conflict` | | 2 failures | 0 |
  | M19 `businessDayAt` back to `lastClosedDay` | | 0 | 0 (equivalent for every reachable state) |
  | M20 simulator gate forced on | | | 1 failure |
  | M21 future snapshot fallback | | 1 failure | |
  | M22 receipt without VAT rows | | | 2 failures |
  | M23 old refund display | | | 1 failure |
  | M24 sub-cent label amount allowed | 1 failure | 0 | |

- Design-system grep of `apps/desktop/src` (excluding tests):
  - no hex or rgb colours, no px literals, no `style=`;
  - no raw `button`, `input`, `select`, `textarea`, `table` or `dialog` elements;
  - the new screens (`StoreMentions`, the recovery Banner, the receipt) use `Panel`, `TextField`, `Banner`, `Button` and `DataTable`.
- i18n: all 457 static `t('…')` keys exist in `fr.ts` except `does.not.exist`, which comes from a test. Every dynamic key exists except `error.open_ticket_conflict` (R2-F7).
- Ownership: every commit in `0a2b9de..49436f4` stays inside its owner's paths. Backend-builder edited `packages/core/src/devices/ticket-document.ts` (core, owned). The orchestrator committed the test report under `docs/reviews/`, as in earlier rounds.
- Dependencies: no new dependency.

## Open questions for the human

1. **FISCAL, lost ticket day (R2-F6).** A ticket lost on D and recovered on D+1: should it count in the Z of D (when D is still open) or in the Z of D+1? Proposed default: D, from `openedAt`, when D is not closed yet.
2. Carried from round 1 and still unanswered in the plan:
   - confirm the label-price-on-kg rule (Q5) and the bin shortfall lot (Q6);
   - the `kilo_app` role must exist before the first PostgreSQL migration (Q7);
   - whole pieces only (Q8).
