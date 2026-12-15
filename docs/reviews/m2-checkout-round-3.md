# Review: m2-checkout, round 3

- Reviewer: reviewer (opus)
- Branch: kilo/m2-checkout against origin/main (4118771)
- Commit reviewed: f87f47e (round 2 fixes: `49436f4..f87f47e`)
- Date: 2026-12-15

## Verdict

APPROVE

All eight round 2 findings are closed or reduced to NITs. Each fix is backed by a test that fails when the fix is reverted (16 of 16 mutations caught). The reviewer's probes found no BLOCKER or MAJOR regression. Five MINOR and four NIT findings remain as hardening items for the human packet. One of them, R3-F1, means the "abandon of a sold id writes nothing" half of the round 2 acceptance criterion for K-POS-018 is not met. Its classification is explained below.

## Verification run by the reviewer

All runs were on f87f47e, with `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test` set after `scripts/dev-postgres.sh`.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | No manifest or lockfile change in `49436f4..HEAD` |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm build` | pass | Server included |
| `pnpm test` | pass | core 270, design-system 332, db 277 + 1 skipped (pre-existing M1 synthetic-year test), server 185 (PostgreSQL suites ran), desktop 181 |
| `cd analytics && uv run pytest -q` | pass | 129 passed |
| `pnpm e2e --trace off` | pass | 14 passed. M2 (a): 34 tickets, 4 refunds, cash gap 0. M2 (b): pending 3, 6, 9, 12, then every event delivered once. M2 (c): add-line p95 7.5 ms (budget 300), validation 182.9 ms (budget 3000) |

The test report (`docs/reviews/m2-checkout-test.md`) gives the same counts. Its timings (p95 6.5 ms, validation 163 ms) differ only by run-to-run variance.

## Round 2 findings

| Finding | Status | Evidence |
| --- | --- | --- |
| R2-F1 Z of a day not yet started | closed | `pos-commands.ts:643-645` compares against `parisDay(now)`, not against the business day. Probe P2b: a second Z the same evening is now `invalid_input` ("day 2026-03-11 is after today 2026-03-10"). Test « refuses a Z after today even when a late sale moved the business day (P2b) ». The next calendar day's sales stay on 03-11 and its Z is done that evening. On screen, `ClosingScreen.tsx:51,95,103,123` shows « Prochain Z : le … » with no float field and no close button (test « after the Z of today, says when the next Z is due »). Mutations N1 (guard removed, 3 db failures) and N12 (`future: false`, 1 desktop failure) are caught. Residual risk in R3-F3 |
| R2-F2 phantom `sale.abandoned` from the open-slot race | closed | `model.ts` `addLine` assigns the ticket id synchronously from the first line. The `generation` and late-id logic is gone. Reviewer desktop probe with `saveOpen`/`loadOpen` delayed 5, 50 and 200 ms, 4 quick adds, pay, next ticket: 0 abandoned and 1 sale every time (round 2: 2 phantoms at 5 ms). The repo test uses a 25 ms delay. N9 (no synchronous id) fails 2 desktop tests. db backstop: `abandon` is idempotent per id (`pos-commands.ts:316-320`), and `completeSale` refuses an abandoned id (`:376`). N4 and N5 are caught by db. See R3-F1 for the sold-id case |
| R2-F3 derived weight printed on the receipt | closed | `model.ts:326`: a `label_price` line with `quantityDerived` or `stockFlag` prints one item at the label amount and no grams. Test « price-embedded label on a kg product ». N10 is caught |
| R2-F4 impossible and empty days | closed | `isCalendarDay` (`pos-commands.ts:291-295`) and `day_empty` (`:660-662`). Probe P3: `2020-01-01` and `2026-03-09` give `day_empty`. `2026-02-30`, `9999-99-99` and `2026-02-29` give `invalid_input`. N2 and N3 are caught |
| R2-F5 empty store name, no warning at the till | closed (see R3-F4) | `model.ts:312` falls back to `app.store`. A manager-only Banner on the sale screen lists the missing mentions. N11 and N15 are caught |
| R2-F6 lost-ticket record details | closed | A recovered ticket is dated and priced at `openedAt` while its day is open (`pos-commands.ts:322-343`). The payload carries `openedAt`. The event's `at` stays the append time, so chain order is unchanged (test asserts `e.at`). `dropHeld` now writes the abandon before it removes the draft (`SaleScreen.tsx` `dropHeld`, N13 caught). Persistence failures show « Ticket en cours non protégé » (N14 caught). Residual risk in R3-F2 |
| R2-F7 i18n and error mapping | closed | `error.open_ticket_conflict`, `error.day_empty` and `pos.z.err.input` exist. `invalid_input` maps to the future message only when the day is in the future. Every `KiloErrorCode` has an `error.*` key (script check) |
| R2-F8 NITs | partly closed | The `draft.ts:47` comment and `STATUS.md` are fixed. The simulator gate is unchanged, and the round 1 and round 2 fix tasks still have no brief files (R3-F8) |

## Acceptance criteria (round 2 fix tasks)

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-POS-017 | `closeDay` refuses a day after `parisDay(now)`, an impossible date, and an empty earlier day. A P2b test exists | yes | `pos-commands.test.ts` « closeDay guards (R2-F1, R2-F4) », N1, N2 and N3 |
| K-POS-017 | Closing screen says when the next Z is due and offers no close | yes | `PosScreens.test.tsx`, N12 and N16 |
| K-POS-018 | Slow `DraftStore` (≥ 20 ms) and two quick adds: 0 abandoned, 1 sale | yes | `SaleScreen.test.tsx` (25 ms), reviewer probe up to 200 ms, N9 |
| K-POS-018 | `abandonTicket` for an id already abandoned writes nothing. `completeSale` of an abandoned id gives `duplicate_ticket` | yes | « one outcome per ticket id », N4 and N5 |
| K-POS-018 | `abandonTicket` for an id already **sold** writes nothing | no | R3-F1 |
| K-POS-019 / K-POS-018 | `label_price` kg line prints no weight. Header falls back to the app store name. Manager warning shown | yes | `receipt.test.tsx`, `SaleScreen.test.tsx`, N10, N11 and N15 |
| K-DSY-011 | `DayClose` renders no close button without `onClose`. INDEX updated | yes | `DayClose.test.tsx` (2 tests), `NotDue` story, `INDEX.md` row and K-DSY-011 note, N16 |
| K-PLT-033 | Draft id comments | yes | `draft.ts:47-50` |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | The new data is the optional `openedAt` field in `sale.abandoned` (guard `optional(str)`). No event is updated, and abandon and sale are both idempotent per id. `store.verify()` passes in the recovery-dating test. The server chain verifies after the offline day (PostgreSQL suites and e2e (b)). R3-F1 adds a contradictory event, but it rewrites nothing |
| 2 | Sale never waits on the network | ok | Persistence stays on the local queue. e2e M2 (b) passes. The unprotected warning is local state |
| 3 | Frozen price snapshots | ok | The receipt still renders only from the recorded sale. The label-only line uses the recorded `totalMicros` and `discountMicros`. A recovered ticket is priced with the snapshot in force at `openedAt`, its own time, and history is not rewritten |
| 4 | Scale weight unmodified | ok | The derived grams of a label-price line no longer print as a weight (N10). Weight lines are unchanged |
| 5 | Rounding up, margin at or above target | not applicable | Manual prices only in M2 |
| 6 | FEFO allocation, bulk bin lot | ok | `allocate.ts` and the allocation code are unchanged since round 2, where M1, M2 and M8 were caught. Probe P6 again draws 300 g from `tom1` and restocks 300 g |
| 7 | No grid reorder during open ticket | ok | The freeze code in `SaleScreen.tsx` is untouched by the diff. Its round 2 test is unchanged and passes |
| 8 | No out-of-stock product in a top slot | not applicable | The dynamic zone comes in M4 |
| 9 | Lot and expiry required for packaged goods | ok | M1 e2e (b) passes |
| 10 | No deletion path, no customer data | ok | `dropHeld` deletes a working draft only, after its event. No customer data was added |

## Findings

### R3-F1 [MINOR, FISCAL] `abandonTicket` on an id that was already sold still writes `sale.abandoned`

- Where: `packages/db/src/kilo/pos-commands.ts:316-320`. Only `abandonedByTicket` is checked, not `salesById`. In the UI, the path is `apps/desktop/src/features/pos/SaleScreen.tsx:149-151`.
- Reproduction:
  - Core probe Q5: `completeSale({ id: 'S1' })`, then `abandonTicket({ id: 'S1' })` writes a `sale.abandoned`.
  - Desktop probe (scratch copy): make `drafts.clearOpen` throw once, sell a ticket, then tap a tile. The next ticket finds the sold ticket in the slot and records it as `interrupted`. The `ticketId` of that event equals the id of the `sale.completed`.
- Expected: one outcome per ticket id. The round 2 acceptance criterion for K-POS-018 says that `abandonTicket` for an id already abandoned **or sold** writes nothing.
- Actual: the sold ticket also counts in the Z `abandonedCount`. Money totals are unaffected.
- Why MINOR and not MAJOR: it only happens after an IndexedDB write failure, which the cashier now sees as « Ticket en cours non protégé ». The orchestrator's shared contract in the plan covers only the abandoned-id half. No invariant or human decision is broken.
- Suggested fix, for the next backend task: in `abandon`, `if (draft.id !== undefined && s.salesById.has(draft.id)) return null;`, plus a db test.

### R3-F2 [MINOR, FISCAL] A recovered ticket can be dated before the last closed day, which gives an out-of-order Z

- Where: `pos-commands.ts:325-333`. The only check is that the `openedAt` day itself is not closed.
- Reproduction (probe Q1):
  1. A ticket is lost on 03-10, with no other activity that day.
  2. 03-11 is sold and closed before any recovery runs.
  3. Recovery on 03-12 writes the abandon on 03-10, and the default Z then closes 03-10 after 03-11.
  4. The closures are recorded as 03-11, 03-10, 03-12.
- Reachability: not through the UI today. Recovery runs at every sign-in (`App.tsx:87-97`), and closing 03-11 needs a manager sign-in, which runs recovery first. It needs a recovery that keeps failing, or a clock change.
- Suggested hardening: also require `parisDay(openedAt) >= lastClosedDay`. Otherwise use the current business day, as for a closed day. This matches the default that the orchestrator wrote ("while that day is open").

### R3-F3 [MINOR, FISCAL] Morning Z after a late sale: the screen offers to close today with no hint

- Where: `ClosingScreen.tsx:46-52`.
- Reproduction (probe P2):
  1. Z on 03-10 at 18:00Z.
  2. A late sale at 18:30Z is labelled 03-11, which is correct.
  3. On the morning of 03-11, the screen proposes « 11/03 », 1 sale, with the close button and no banner.
  4. Closing it then moves every 03-11 daytime sale to 03-12.
- The backend allows this on purpose: a Z of the current day can be done at any hour, and the test « refuses the late Z the next morning only when it is not yet its day » relies on it. So this is a misuse risk, not a defect against the « late Z » decision.
- Suggested hardening: an info line on the Z of the current calendar day saying that it closes today's sales.

### R3-F4 [MINOR] With no store name set, the receipt prints the demo name

- Where: `model.ts:312` falls back to `t('app.store')`, which is « Épicerie du Marché ».
- The reviewer asked for this fallback in round 2. On a legal receipt it prints a fictitious store name until a manager fills in Réglages. The manager banner reduces the risk.
- The human may prefer one of these: block printing, use a neutral label, or require the mentions at pairing.

### R3-F5 [MINOR] The closing screen is computed once

- Where: `ClosingScreen.tsx:33-57`. The query depends only on `[floatMicros, device]`.
- A screen left open across midnight Paris keeps a stale `future` or `late` flag until the next input.
- The backend still refuses a future day, so nothing wrong can be written. The flag on screen can only be stale.

### R3-F6 [NIT] Checks on `openedAt`

- `openedAt <= now` (`pos-commands.ts:325`) compares strings. It is correct for the `toISOString()` values that the app writes, but it is fragile with mixed formats.
- An empty `openedAt` makes the payload guard throw (`openedAt: non-empty string`). Recovery then fails and the slot is kept, so the ticket is resumed, not lost.
- Neither case can be reached through `DraftStore`, which always writes an ISO timestamp.

### R3-F7 [NIT] Recovery could run against the fallback draft store (from reading only, not reproduced)

- Where: `services.tsx:296-310` and `App.tsx:87-97`.
- If `kilo` were ready before IndexedDB opened, recovery would read the in-memory fallback and not run again in that session. The sale screen would then resume the lost ticket instead of recording it.
- In practice, sign-in is manual, so IndexedDB is open well before. The issue is pre-existing.

### R3-F8 [NIT] Two round 2 NITs remain

- The simulator gate still reads `import.meta.env['VITE_KILO_SIM']`, so the dead simulator code ships, although it cannot be enabled.
- The round 1 and round 2 fix tasks have no brief files in `docs/plans/m2-checkout/briefs/`. Their acceptance criteria live in the review files and the plan table.

## Fix tasks

None required for this verdict. Suggested follow-ups, to fold into each owner's next task:

| Item | Owner | Closes |
| --- | --- | --- |
| `abandon` returns null for a sold id, plus a db test | backend-builder | R3-F1 |
| `openedAt` day must not be before the last closed day | backend-builder | R3-F2, R3-F6 |
| Info line on a Z of the current calendar day, refresh the closing data on the clock | frontend-builder | R3-F3, R3-F5 |

## Probes run

The probes are in `/tmp/claude-0/s/018977975287/scratchpad/r3probe/`: Vitest against the worktree sources, plus `R3Probe.test.tsx.txt`, the desktop probe. Mutations ran in `/tmp/claude-0/s/018977975287/scratchpad/mut3/`, an export of f87f47e (`mut.sh`, `mut.out`).

- Round 2 probes rerun:
  - P1, forgotten Z: closes 03-10 with 2 sales. The next sale is 03-11, number 3.
  - P2b: second Z the same evening refused.
  - P3: impossible and empty days refused.
  - P4: numbering 1, 2, 3; replay gives next = 4; device E starts at 1.
  - P5: recovery idempotent; `T1` abandoned then sold gives `duplicate_ticket`; double abandon writes one event; `open_ticket_conflict`; a role without `sell` keeps the slot.
  - P6: label price on a kg product draws 300 g and restocks 300 g. A sub-cent label amount is rejected.
  - Round 1 `b.probe` « UI path »: its direct `closeDay(businessDay)` is now `earlier_day_unclosed`. That is the intended guard.
- Recovered ticket dating:
  - Q2: a ticket opened after the Z of D and recovered the same evening goes to D+1. A second Z the same evening is refused. D+1 closes the next evening with abandoned = 1.
  - Q3: `23:30Z` (00:30 Paris) goes to the next day, and a `+01:00` offset is handled.
  - Q4: with no snapshot at `openedAt`, the ticket falls back to the recovery day and price.
  - Q1: see R3-F2.
- Calendar edges (Q6): Z at 23:30 Paris closes 03-10. Z at 00:05 Paris closes 03-11. The DST day 03-29 closes. `2024-02-29` gives `day_empty`, `2026-02-29` gives `invalid_input`.
- Refund-only day (Q7): a refund on 03-11 for a 03-10 sale makes 03-11 closable. Its Z has 0 sales.
- Held ticket (Q5): the held draft id becomes the ticket id. A held ticket that was cancelled and then resumed after a crash cannot be sold (`duplicate_ticket`). That is the intended outcome. Two id-less abandons get distinct ids.
- Desktop race: 5, 50 and 200 ms store latency, 4 quick adds, pay, next ticket. Result: 0 abandoned and 1 sale each time. `clearOpen` failure: R3-F1.
- Mutations:

  | Mutation | db | desktop | DS |
  | --- | --- | --- | --- |
  | N1 no calendar guard | 3 failures | 0 | |
  | N2 regex-only date check | 1 failure | | |
  | N3 no `day_empty` | 1 failure | | |
  | N4 abandon not idempotent | 1 failure | 0 | |
  | N5 sale of an abandoned id allowed | 1 failure | 0 | |
  | N6 `openedAt` ignored | 1 failure | | |
  | N7 `openedAt` used even when its day is closed | 1 failure | | |
  | N8 recovered ticket priced at recovery time | 1 failure | | |
  | N9 no synchronous ticket id | | 2 failures | |
  | N10 receipt prints derived weight | | 1 failure | |
  | N11 no store-name fallback | | 1 failure | |
  | N12 closing `future` always false | | 1 failure | |
  | N13 `dropHeld` removes before abandon | | 1 failure | |
  | N14 save errors silent | | 1 failure | |
  | N15 no missing-mentions banner | | 1 failure | |
  | N16 DayClose button always rendered | | 1 failure | 1 failure |

- Design system: a grep of `apps/desktop/src` (tests excluded) finds no hex or rgb colours, no px literals, no `style=`, and no raw `button`, `input`, `select`, `textarea`, `table` or `dialog` elements. The new Banners use `Banner`. `DayClose` changed in `packages/design-system` (K-DSY-011), with a story, tests and an INDEX row.
- i18n: every new key exists in `fr.ts`, including `settings.store.field.*` used by the mentions banner. Every `KiloErrorCode` has an `error.*` key.
- Ownership:
  - `ff6e99d` and `58ea7f1` (backend-builder): core and db only.
  - `04c57fb` and `fbf3509` (frontend-builder): `apps/desktop/src` only.
  - `58cd530` (design-system-agent): `packages/design-system` and `docs/design-system`.
  - Orchestrator: plan, STATUS and the test report under `docs/reviews/`, as in earlier rounds.
- Dependencies: no new dependency.

## Open questions for the human

1. **FISCAL, lost ticket day (orchestrator default, needs your confirmation).** A ticket lost on D counts in D's Z, dated when it was opened, while D is not closed. Otherwise it counts on the current business day. The reviewer agrees with this default. See R3-F2 for the one unguarded edge.
2. **FISCAL, Z timing.** A Z of the current day may be done at any hour. After a late sale, a morning Z closes the whole new day early (R3-F3). Keep it as it is, or warn or forbid before a set hour?
3. **Receipt without a store name** (R3-F4): print the demo name, a neutral label, or block printing until the mentions are set?
4. Carried from earlier rounds and still open in the plan:
   - the label-price-on-kg rule (Q5) and the bin shortfall lot (Q6);
   - the `kilo_app` PostgreSQL role before the first migration (Q7);
   - whole pieces only (Q8).
