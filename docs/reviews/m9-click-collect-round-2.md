# Review: m9-click-collect, round 2

- Reviewer: reviewer (opus)
- Branch: kilo/m9-click-collect against origin/main
- Commit reviewed: ff68c66 (« Merge K-POS-041 »); delta reviewed: 43dd277..ff68c66
- Date: 2026-12-25

## Verdict

APPROVE

F1 to F7 from round 1 are closed and their tests pass. The new code (label lines carrying `orderPrice`, `labelAmountMicros`, the status-token HKDF key, the bounded limiter, the sign-up ordering, `release-check.mjs`, and the receipt line « (d'après l'étiquette) ») keeps invariants 1 to 10. The remaining remarks are MINOR or NIT with no behaviour impact.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | exit 0 |
| `pnpm -r typecheck` | pass | exit 0 |
| `pnpm exec prettier --check .` | pass | |
| `pnpm -r test` with KILO_TEST_DATABASE_URL and KILO_TEST_ADMIN_DATABASE_URL | pass | core 771, design-system 681, db 544 (+1 skipped), server 502 (+2 skipped), store 47, desktop 581, server-launcher 22 |
| `node --test scripts/release-check.test.mjs` | pass | 8/8 |
| `uv run pytest` (analytics) | pass | 202 passed |
| store Playwright (`--trace off`, port 4310) | pass | 28 passed (desktop and mobile) |
| desktop Playwright (`--trace off`, port 4173) | pass | 40 passed, 1 skipped (m5-acceptance C, pre-existing); orders.spec passed, including the new label step |

## Round 1 findings

| Finding | Status | Evidence |
| --- | --- | --- |
| F1 MAJOR: a label at pickup loses the order price | fixed (D12, option a) | `withOrderPrice` (`packages/core/src/orders/till.ts`) is applied to scale weighings and scanned labels of a product still to weigh (`SaleScreen.tsx`, scan and `addWeight`). `priceDraft` accepts `orderPrice` on `label_weight` and `label_price` under `assertOrderLine` (`pos-commands.ts`). Goldens in db `orders.test.ts`: weight label 5,65 €, price label 2,05 €, print-record label 2,00 €, not lower, refusals, recovery. The e2e step scans a label at pickup (9,54 € expected and checked). |
| F2 MINOR: account row without its event | fixed | `ordering.ts` sign-up: address check, then the event, then the row, all under the server chain lock. The integration test covers a failed append (no account) and a failed row after the event (the retry completes). |
| F3 MINOR: release republish and placeholder notes | fixed | `scripts/release-check.mjs` runs in `meta` for push and `publish` runs, before any build: it refuses a published release and « unreleased », « (en cours) » or « TODO » in the section. A draft (404) and an existing tag without a release still re-run. CHANGELOG 0.1.0 is filled and dated, and the check passes on it. |
| F4 MINOR: status token keyed with the signing scalar | fixed | `status-token.ts`: `KILO_ORDER_TOKEN_SECRET` (at least 32 characters), else an HKDF-SHA256 subkey with label `kilo-order-status`. Rotation is documented (hosting.md, M9-20). See N1. |
| F5 MINOR: limiter scan | fixed | `rate-limit.ts`: constant work per call (at most 2 front evictions), map capped at 10 000 keys, entries kept in window-start order by delete and re-insert. Tested in `rate-limit.test.ts`. |
| F6 MINOR: plan table and briefs | fixed | Plan table rows K-PLT-138 to K-PLT-142 and K-POS-041; wave text; `briefs/round-1-fixes.md`; D12, D13 and checklist M9-18 to M9-21. |
| F7 NIT: state set during render | fixed for the M9 code | `OrdersScreen` keeps the rank in a ref updated inside the query. `arrivals.ts` sets state in the query callback. The order-drop logic in `SaleScreen` is now an effect, skipped while a sale validates (`busy`), so collecting the order does not strip the prices of the ticket being sold. |

## New code reviewed

- **Label lines with `orderPrice` (D12).**
  - `label_weight` uses the label grams as read (invariant 4) and the lower of the order and current price per kg.
  - `label_price` uses the printed net weight when the print records know it. Otherwise it derives grams from the current price per kg, as the existing stock estimate does, and applies the order price only when the charge never exceeds the printed amount (`orderLabelCharge`; a whole-cent check is also applied).
  - The `labelPriceOutdated` mark compares against the current price, so an order price is not reported as an outdated label.
  - The line is then recorded as `label_weight` with `quantityDerived` and `labelAmountMicros`, and without `grossGrams` (D13, M9-19). The payload guard adds `labelAmountMicros: optional(nonNegInt)`, so old events still validate.
  - Recovery rebuilds the scanned `label_price` line from `labelAmountMicros`.
- **Receipt.** `buildTicketDocument` labels a derived weight « {nom} (d'après l'étiquette) » through the i18n key `receipt.weightFromLabel`. The line shows « Poids d'après l'étiquette ». Both are asserted in `orders.test.tsx:329-343`. This agrees with D13 and R-P5: a derived weight is never presented as a till weighing.
- **Status tokens.** New tokens come from the HKDF subkey. `previous` (the raw scalar) is accepted only while no secret is set, so the M9 links issued before the fix keep working. Comparison is constant-time (`safeEqual`). See N1.
- **Sign-up.** If the row fails after the event, a `customer.registered` event names an id with no row. It carries no personal data and is harmless, and the comment documents it. The address check under the server chain lock replaces the reliance on the unique constraint for the 409. The constraint still backs it.
- **Release check.** `isPublished` treats only `(HTTP 404)` as free; any other `gh` failure fails the run, so an API error never reads as « not published ». The heading pattern is shared with `release-notes.mjs`.

## Grid freeze adjusted during render (`SaleScreen.tsx:215-229`)

`frozen` and `frozenGrid` are set during render behind guards that settle in one extra render. This is React's documented pattern for adjusting state from the previous render, and it predates M9. For invariant 7 it is the better choice. The freeze is taken in the same render where `open` becomes true, before paint. An effect would run after the first painted frame of the open ticket, so a sync landing in that window could let the live order show once. It would also trip `react-hooks/set-state-in-effect`. I accept it as is; no finding.

## Invariants (delta)

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events, hash chain | ok | No update or delete. Sign-up writes the event first. `auditChain` is ok in the new goldens. |
| 2 | Sale never waits on the network | ok | The label path is local. The order-drop check reads the local DB. |
| 3 | Frozen snapshots | ok | `orderPrice` and `labelAmountMicros` are recorded on the line and never rewritten. |
| 4 | Scale weight unmodified | ok | Label grams as read. A derived weight is flagged `quantityDerived`, has no `grossGrams`, and is labelled on the receipt (D13). |
| 5 | Rounding, margin | not affected | |
| 6 to 9 | | not affected | |
| 7 | No grid reorder during an open ticket | ok | See the section above. |
| 10 (D1) | PII server-only | ok | No new personal field. Compose gains `KILO_ORDER_TOKEN_SECRET` only. |

## Findings

### N1 [MINOR] The legacy raw-scalar status key is accepted indefinitely when no secret is set

- Where: `apps/server/src/status-token.ts:30-36` and `:44-51`.
- Scenario: without `KILO_ORDER_TOKEN_SECRET`, every status check also verifies an HMAC keyed with the archive-signing private scalar. Signing no longer uses it. 0.1.0 is the first release with orders, so no field token signed with the raw scalar exists, and the fallback only keeps the two-purpose use of the key alive.
- Owner: backend-builder.
- Suggested fix: drop `previous` before or soon after 0.1.0, or accept it only for orders placed before a cut-off date. No security impact today: both keys are secret, 256-bit and compared in constant time.

### N2 [NIT] Side effects inside query functions

- Where: `apps/desktop/src/features/orders/OrdersScreen.tsx:30-38` and `arrivals.ts:32-43`. These write refs and set state from inside `useKiloQuery` callbacks.
- This is correct with sequential refreshes. Two overlapping refreshes could resolve out of order, but the result is still a stable rank and an idempotent « fresh » set, so it has no visible effect.
- Owner: frontend-builder. No action required.

## Fix tasks

None required for APPROVE. N1 can go in the post-release backlog.

## Probes run

- Reread the `orderLabelCharge` bounds against the db goldens: 2,01 € at 20,00 €/kg with a 19,99 €/kg order price is refused, because the charge would exceed the label (core test). Amounts that are negative, zero or not whole cents fall back to the usual path.
- Checked that `withoutOrder` also strips `orderPrice` from `label_price` lines, so a ticket whose order stopped being ready is charged the label.
- Checked that the `release-check` step runs on `push` and on `publish: true`, and is skipped for draft dry runs.

## Open questions for the human

- None new. M9-18 to M9-21 record the provisional choices of this round (fiscal M9-18 and M9-19, `.env.example` to complete by hand for M9-20).
