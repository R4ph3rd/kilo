# Review: m3-pricing-labels, round 1

- Reviewer: reviewer (opus)
- Branch: kilo/m3-pricing-labels against origin/claude/vibrant-rubin-wv6b4n
- Commit reviewed: fc3529d
- Date: 2026-12-15

## Verdict

CHANGES_REQUESTED

The price engine, the frozen label snapshots and the blocked-label flow are correct. Every build, test and e2e stage passes when I rerun it. Mutation probes confirm that the tests guard rounding, the threshold, the floor and reprints.

Three MAJOR findings remain:
- The spec gives the cashier label printing and weighing, but cashiers cannot reach Étiquettes.
- A bin refill from the Stock screen queues no bin label, although the spec lists bin fill as a trigger.
- A supplier increase of exactly 3 % creates a proposal whenever the unit cost has no exact micro value, which is the usual case with a loss rate.

## Verification run by the reviewer

Fresh worktree at fc3529d. PostgreSQL was up and `KILO_TEST_DATABASE_URL` was set. Port 4173 was free before e2e, and no preview server was left behind.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm -r typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm -r test` | pass | Results per package below this table |
| `pnpm build` | pass | |
| `cd analytics && uv run pytest -q` | pass | 136 passed |
| `pnpm e2e --trace off` | pass | 18 passed, including `m3-acceptance.spec.ts` |

`pnpm -r test` results per package:
- core: 419 passed
- design-system: 362 passed
- db: 325 passed and 1 skipped (`synthetic.test.ts:67`, ENV, as in M2)
- server: 191 passed
- desktop: 214 passed

`pricing_vectors.json` holds 116 cases. 102 of them have a rounded price, and I checked those with Decimal:
- none has a real margin under its target;
- none has a rounded price off the step;
- 33 carry a floor price.

The fixture includes both spec golden examples, `lentils` and `tomatoes`.

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-ANA-004 | 100+ vectors with spec goldens, zero loss, approach, piece, steps, VAT 5.5/10/20, floor, hierarchy, threshold under/at/over, rationale | yes | 116 cases, pytest green, my Decimal check above |
| K-PRC-001 | Engine in integer micros, all vectors exact, property test on margin | yes | `core/pricing/pricing.test.ts`. Mutation: rounding `up` changed to `halfEven` fails 59 tests; threshold `>` changed to `>=` fails 3 |
| K-PRC-002 | Template model, 3 defaults, builders, EAN-13, mandatory fields, LabelPrinter port | yes | `core/labels/labels.test.ts`, `devices/label-printer.ts` |
| K-DSY-012 | Template-driven labels, blocked queue item, review card actions and floor, TicketLine marker, type tokens, INDEX | yes | DS tests. `kilo.css` has no raw px `font-size` left. INDEX has notes for K-DSY-012 and K-DSY-013 |
| K-PLT-034 | R3-F1, R3-F2, R3-F6 with tests | yes | `pos-commands.ts:322` (sold id), `:330-343` (last closed day, parsed instants) |
| K-PRC-003 | Rules by events, proposals on >3 % or no price, accept/adjust/ignore, floor refusal with minimum, old price kept, history and weekly margin | partly | Works, but the delivery path proposes at exactly 3 % (F3). No db test covers the "at 3 %" boundary |
| K-PRC-004 | One queue, blocked then bound, `label.printed` keeps snapshot and values, reprint, templates, shelf weighing, invariant 3 | yes | `db/labels.test.ts`. Mutation: reprint from the current price fails 2 tests |
| K-PRC-005 | Calculator, rules editor, queue with floor refusal, history | yes | `pricing.test.tsx`, `Calculator.test.tsx`, e2e (a) and (d). The manual tab shows no minimum price (F5) |
| K-PRC-006 | One-tap print through the port, blocked link, template editor with preview, reprint, shelf weighing | yes for managers and receivers | `LabelsScreen.test.tsx`. Cashiers have no access (F1) |
| K-POS-020 | R3-F5. Stock-check marker in Retours and ticket review | partly | Closing screen and sale or ticket marker are done. The orchestrator deferred the Retours marker (F7) |
| K-PRC-007 | e2e (a) to (d) | yes | `m3-acceptance.spec.ts`, 18/18 in my run |
| K-PRC-008 | Optional `costMicros` on `setManualPrice`, floor on parcel cost | yes | db test, plus my probe: 0, -1, 1.5 and 2^53 are refused with `invalid_input` |
| K-DSY-013 | `ean13` exact, copies read-only or controlled, ScaleReadout `actionLabel` | yes | DS tests |
| K-PRC-009 | Calculator floor, exact EAN, read-only copies, ScaleReadout, link to the review tab | yes | desktop tests |
| K-PRC-010 | Confirmations stay visible | yes | desktop tests and e2e |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | New types `price_rule.set`, `label.bound` and `label_template.saved` are appends with guards (`events/payload.ts`). Binding a pending label is a new event, and no job is rewritten. My probe chain (delivery, accept, print, verify) returns `{ok:true}` |
| 2 | Sale never waits on the network | ok | Pricing, queue and print are local commands. Printing goes through the browser driver. M3 changed no sale path except the abandon guard |
| 3 | Frozen price snapshots | ok | `label.printed` stores the snapshot id, the template and the full document. `reprint` replays the original record (`label-commands.ts:190-200`). `labelDraftsForPrice` skips printed jobs. Mutation probe confirms the guard |
| 4 | Scale weight unmodified | ok | `queueWeighedLabel` stores `netGrams` as passed (positive integer check only). `ShelfWeighing` passes `latest.current.grams`. EAN W-layouts encode grams unchanged |
| 5 | Rounding up, margin at or above target | ok | `ceilToStep` on the exact rational. `meetsMargin` is exact. There is a property test, 102 vectors are checked, and the mutation fails 59 tests. Adjusted or manual prices are not step-rounded by design (F6) |
| 6 | FEFO allocation, bulk bin lot | not applicable | Untouched |
| 7 | No grid reorder during open ticket | not applicable | Untouched. The `TicketLine` marker only adds a badge |
| 8 | No out-of-stock product in a top slot | not applicable | Untouched |
| 9 | Lot and expiry required for packaged goods | ok | Receiving validation untouched. Weighed and repack labels refuse a lot without expiry (`missing_expiry`) |
| 10 | No deletion path, no customer data | ok | No delete command. The ignore reason is free text from the manager. The bin QR is `kilo:bin:<code>` |

## Findings

### F1 [MAJOR] Cashiers cannot print labels or weigh at the shelf, which the spec gives them

- Where: `packages/db/src/users/roles.ts:26` (`cashier: ['sell', 'refund', 'drawer']`) and `apps/desktop/src/app/access.ts:13` (the Étiquettes route needs `label.print`).
- Spec: `mvp-spec.md:53`, "Employé de caisse | Encaissement, pesée, impression d'étiquettes".
- Reproduction: sign in as a cashier. Étiquettes is not offered, and `printLabels`, `queueWeighedLabel` and `reprint` throw `forbidden`.
- Expected: a cashier prints queued labels and weighed labels.
- Actual: only the manager and the receiver can. The plan lists this as "Open for the human" but does not resolve it. The spec of record says yes.
- Note: template editing stays manager-only (`settings`), which is fine.

### F2 [MAJOR] A bin refill queues no bin label

- Where: `packages/db/src/kilo/commands.ts:883-905` (`fillContainer`), used by `apps/desktop/src/features/stock/StockScreen.tsx:344`.
- Spec: Module 3 label types, `mvp-spec.md:237` and `docs/modules/pricing-labels.md`: shelf or bin label, trigger "Prix validé, remplissage de bac".
- Reproduction: fill a bin from a stock lot in Stock. No `label.queued` is written.
- Expected: one shelf label for the product, carrying the new lot.
  - It uses the price in force, or it is blocked when the product has no price.
  - The QR, origin and allergens come from the new lot.
- Actual: nothing is queued. The bin label keeps the origin of the previous lot.
  - Receiving into a bin does queue a label, because every delivery line does.
  - The daily refill from reserve stock does not, and that is the common case in a bulk store.
- The plan's K-PRC-004 criterion lists only delivery and price triggers, so this gap was in the plan as well.

### F3 [MAJOR] A cost rise of exactly 3 % proposes a new price when the unit cost is not a whole micro

- Where: `packages/db/src/kilo/commands.ts:316-330` (`proposeFor`). The rule compares two costs that were each rounded half-even to 1 micro (`price.ts:117`). The reference is `referenceCost`, the rounded cost of the last proposal.
- Reproduction (probe, lentils, loss 2 %):
  1. Deliver at 38.00 and accept.
  2. Deliver at 39.14, which is exactly +3 %. Costs are 3 877 551 and 3 993 878 micros, and the rounded ratio is just above 1.03.
  3. A proposal is created.
- Expected: per the spec, plan and K-ANA-004 vectors, "strictly above 3 %; exactly 3 % does not propose". The core test enforces this on integer costs.
- Actual: proposals at an exact 3 % depend on the rounding direction of both costs. Supplier increases of a round 3 % on products with a loss rate are realistic.
- No db test covers the boundary at the delivery layer.
- No price changes without the manager, so the harm is a spurious queue entry.
- Suggested fix, backend-builder's choice:
  - (a) carry the exact unit cost as an optional numerator and denominator on `price.proposed` (additive), and compare exact ratios;
  - or (b) treat a difference within the rounding error (at most 1 micro on each side) as not above the threshold.

### F4 [MINOR] Pricing functions throw instead of returning their error result on overflow

- Where: `packages/core/src/pricing/price.ts`. `computePrice`, `unitCost` and `floorPriceTtc` call `fromBigInt`, which throws `RangeError` (`money.ts:27`). The declared contract is `PricingResult`.
- Reproduction:
  - Probe: `setManualPrice(id, 5_000_000, { costMicros: Number.MAX_SAFE_INTEGER })` throws a raw `RangeError` from `floorPriceTtc`, not a `KiloError`.
  - From reading `Calculator.tsx:55-66`: a parcel of 99 999 999 € typed with a quantity of 0,001 kg overflows inside render, and the Prix screen would crash.
  - In `proposeFor` the same throw would abort a whole delivery validation. That needs absurd line values, so it is unlikely.
- Expected: `{ ok: false, error: 'INVALID_PRICE' }` or a dedicated overflow error.

### F5 [MINOR] The manual price tab refuses a price under the floor without showing the minimum

- Where: `apps/desktop/src/features/pos/PricesScreen.tsx:102`, now the "Saisie manuelle" tab of Prix. `errorMessage` gives « Prix sous la marge plancher. ».
- Spec: "A price under the floor is refused at save, with the minimum price shown". The calculator and the queue show it. This third save path does not, although `KiloError.data.minimumMicros` is available.

### F6 [MINOR] Adjusted and manual prices are accepted off the step and below the cent

- Where: `price-commands.ts:147-149` and `pos-commands.ts:609-611` accept any positive integer.
- Probe:
  - `setManualPrice(lentils, 6_310_000)` with step 0.05 is accepted.
  - `adjustProposal(p, 7_777_777)` is accepted. That is a price of 7,777777 €.
- The UI parsers limit input to cents, so only an API caller reaches the sub-cent case.
- The step is arguably the manager's choice on a manual price. The human should confirm whether a manual price must be a multiple of the step.
- At a minimum, the db should refuse a price that is not in whole cents.

### F7 [MINOR] K-POS-020 is partly deferred: no stock-check marker in Retours

- The plan's "Added during the build" defers it (needs `RefundSelector` changes). The criterion text includes Retours.
- No human acknowledgement is recorded. List it in the human packet.

### F8 [MINOR] Labels with an embedded weight can disagree with the till after a price change

- Where: `core/labels/document.ts` `buildWeighedLabel`, and the till's `label_weight` line, which prices at the current snapshot (`apps/desktop/src/features/pos/model.ts:183,222`).
- With a W layout (`pos.weighedLayout`), a shelf-printed label shows the price to pay from its snapshot. After a price change the till charges the new price for the encoded grams.
- With the default P layout, the amount is embedded and the two agree.
- Suggested fix: price `label_weight` lines at the label's snapshot when it can be found, or document that stores using W layouts must reprint after a price change.

### F9 [MINOR] The weekly real margin skips every weighed-label sale

- Where: `packages/db/src/kilo/queries.ts:694-698`. `label_weight` lines are counted as `skippedLines`, although they carry a `priceSnapshotId` with a cost.
- Shelf-weighed products, which M3 introduces, therefore show no margin.
- Sales are bucketed by `parisDay(sale.at)` while refunds use `businessDay`. A late sale after a Z can land in a different week from its refund.

### F10 [MINOR] Deferred items the human should see

These are known and listed by the orchestrator. I agree with MINOR for each:
- a blocked label whose price is validated on another device before sync stays blocked until the next validation;
- `label.printed` is written before the physical print, and there is no failure event, so a cancelled dialog needs a reprint;
- logos are stored as free strings in each `label.printed` template copy, with no size bound;
- the M2 round 3 items R3-F3, R3-F4 and R3-F7 are still open (not in M3 scope).

### F11 [NIT] Small items

- `LabelView.tsx:38` passes the literal `'pièce'`. It is the DS enum, but it bypasses i18n.
- The review card shows « 0,00 € » as the current price of a new product (`ReviewQueue.tsx`, `oldPrice ?? 0`).
- History noise: commit b39f3a9 (K-PRC-001) reverted K-PLT-034's db changes, and 345329b restored them. The net diff is correct.
- K-PRC-005 edited `apps/desktop/e2e/pos.spec.ts` to follow its nav change, which is outside `apps/desktop/src/`. The fix was needed and small.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PRC-011 | backend-builder | sonnet | F1 (db), F3, F4 | `pnpm --filter @kilo/db test && pnpm --filter @kilo/core test`. New tests: (1) a cashier can `printLabels`, `reprint` and `queueWeighedLabel` but not `saveLabelTemplate`; (2) lentils, loss 2 %, delivered at 38.00 then 39.14 (exactly +3 %): no proposal, while 39.15 proposes; (3) `computePrice`/`floorPriceTtc` with an overflowing parcel return `ok: false`, and `setManualPrice` with a huge `costMicros` throws `KiloError('invalid_input')`. F1 waits for the human answer below; the default is the spec. |
| K-PRC-012 | backend-builder | sonnet | F2 | `pnpm --filter @kilo/db test`. New test: `fillContainer` with a lot of a priced product appends one `label.queued` shelf job with that `lotId` and the price in force, and the job's document carries the new lot's origin and the bin QR. For an unpriced product the job is blocked and gets bound at validation. Then `pnpm e2e --trace off` stays green. |
| K-PRC-013 | frontend-builder | sonnet | F1 (UI), F5 | `pnpm --filter @kilo/desktop test`. New tests: a cashier sees Étiquettes, prints, and weighs at the shelf, without the template editor; in the manual tab, a price under the floor shows « Prix minimal : x €/kg ». |

F6 to F10 can go to the next milestone or a follow-up task. F6 needs the human's answer first.

## Probes run

The probes were scratch vitest files outside the repo, importing `packages/db/src/kilo/test-util.ts`. Mutations ran on a `git archive` copy in the scratchpad.

- Piece product. 12 jars for 24.00 € gives a cost of 2.000000 € and a proposal of 3.05 € at a margin of 30.82 %. Milli-units are consistent between delivery and engine.
- Exact +3 % on lentils proposes (F3).
- Floor:
  - `adjustProposal` under the floor throws `below_floor` with `minimumMicros` 5 150 000, equal to `floorMinimumMicros` in the queue view;
  - min − 1 is refused;
  - the minimum itself is accepted, and the snapshot keeps the cost 3 877 551.
- `setManualPrice` `costMicros`: 0, -1, 1.5 and 2^53 are refused with `invalid_input`. `MAX_SAFE_INTEGER` throws a raw `RangeError` (F4).
- Prices off the step and below the cent are accepted by `setManualPrice` and `adjustProposal` (F6).
- A delivery of two products, both accepted, then a print, gives a store `verify()` result of `{ok:true}`.
- Mutations, all detected:
  - reprint from the current snapshot: 2 tests fail;
  - step rounding `halfEven`: 59 fail;
  - threshold `>=`: 3 fail;
  - floor check removed from `acceptProposal`: 1 fails.
- Design-system grep over the changed `apps/desktop/src` files (hex, rgb, px, `style={`, raw `button`, `input`, `select`, `textarea`): no hits. `kilo.css` has no raw px `font-size`. Legacy sizes are tokens, under R-M1.

## Open questions for the human

1. Cashiers and labels (F1): the spec gives the cashier "pesée, impression d'étiquettes". Do you confirm that cashiers get `label.print` (print queue, reprint, shelf weighing, but not templates)? If not, the spec needs an amendment.
2. Manual prices and the step (F6): must a manually entered or adjusted price be a multiple of the store step (0.05 or 0.10), or only whole cents?
3. Retours marker (F7): do you accept deferring the « contrôle de stock » marker in Retours to M4?
