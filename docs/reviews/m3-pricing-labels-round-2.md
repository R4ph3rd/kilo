# Review: m3-pricing-labels, round 2

- Reviewer: reviewer (opus)
- Branch: kilo/m3-pricing-labels against origin/claude/vibrant-rubin-wv6b4n
- Commit reviewed: 8e253f5 (fixes: `git diff 7acbe75..8e253f5`)
- Date: 2026-12-15

## Verdict

APPROVE

The three round-1 MAJOR findings (F1, F2, F3) are fixed. Each fix has a test, and each test fails when I revert or mutate the fix. The minors that were addressed (F4, F5, F6, F11 in part) are correct. I found no regression on invariants 1, 3, 4 and 5, on roles, or on delivery validation. Two new MINOR findings and three NITs remain. None of them blocks the merge.

## Verification run by the reviewer

I ran these in a fresh worktree at 8e253f5. PostgreSQL was up and `KILO_TEST_DATABASE_URL` was set. Port 4173 was free before e2e, and no preview server was left behind.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm -r typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm -r test` | pass | core 422, design-system 362, db 330 + 1 skipped (same ENV skip as M2), server 191, desktop 216 |
| `pnpm build` | pass | |
| `cd analytics && uv run pytest -q` | pass | 136 passed |
| `pnpm e2e --trace off` | pass | 18 passed |

These counts match the test report's rerun section.

## Round-1 findings: status

| Round-1 finding | Fix task | Status | Evidence |
| --- | --- | --- | --- |
| F1 [MAJOR] cashier cannot print or weigh | K-PRC-011 (db), K-PRC-013, K-PRC-014 (UI) | fixed | `roles.ts:26` grants `label.print` to the cashier. In `labels.test.ts`, a cashier calls `printLabels`, `reprint` and `queueWeighedLabel`, and `saveLabelTemplate` returns `forbidden`. `users.test.ts` matrix is updated. `auth.test.tsx` shows Étiquettes in the cashier nav. In `LabelsScreen.test.tsx` "Étiquettes: cashier", the cashier prints the queue and weighs at the shelf, and template save is disabled. The test stub was removed (K-PRC-014). |
| F2 [MAJOR] bin refill queues no label | K-PRC-012 | fixed | `fillContainer` (`commands.ts:892,907`) appends `labelDraftForRefill` (`label-queue.ts:110`) in the same `emit`. Three tests cover it: a ready job with the lot, origin « Italie » and `kilo:bin:BIN9`; a blocked job that binds on `setManualPrice`; no duplicate before printing. Mutation that drops the draft: 4 db tests fail. |
| F3 [MAJOR] exact 3 % proposes on rounded costs | K-PRC-011 | fixed (option b) | `costChangeProposesRounded` (`price.ts:315`) is used in `proposeFor` (`commands.ts:330`). A db test delivers lentils at 38.00 → 39.14 (no proposal) → 39.16 (proposes). Mutation back to the strict rule on rounded costs fails that test. My soundness analysis and sweep are below. |
| F4 [MINOR] overflow throws | K-PRC-011 | fixed | `guard` wraps `unitCost`, `computePrice`, `roundUpPrice` and `floorPriceTtc`, which return `{ok:false, error:'OVERFLOW'}`. A core test covers it. `setManualPrice` with `MAX_SAFE_INTEGER` cost returns `invalid_input` and writes nothing (db test). Removing the check fails 1 test. `proposeFor` skips the proposal and the delivery goes on (comment at `commands.ts:319`). The Calculator now gets `ok:false` and renders no result, where it used to throw in render. |
| F5 [MINOR] manual tab hides the minimum | K-PRC-013 | fixed | `PricesScreen.tsx:59-67` shows `pricing.floor` with `minimumMicros`. A test is in `Calculator.test.tsx`. |
| F6 [MINOR] sub-cent prices | K-PRC-011 | fixed per the orchestrator default | `price-commands.ts:152` and `pos-commands.ts:612` refuse prices that are not whole cents. 7 777 777 is refused. 6 310 000 (off the step) is accepted. The test has assertions. Removing the `adjustProposal` check fails 1 test. The step question stays with the human. |
| F11 [NIT] | K-PRC-013 | partly | The `'pièce'` text now goes through i18n `labels.vatSuffix`, and the DS enum value is still passed as `unit`. The review card still shows « 0,00 € » for a new product: `PriceReviewCard.oldPrice` is required, so this needs a DS change. The plan records it. |
| F7 to F10 | none | open, for the human packet | As decided by the orchestrator |

## Acceptance criteria of the fix tasks

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PRC-011 | Cashier prints and queues but cannot save templates | yes | `labels.test.ts` "the role must be allowed to print" |
| K-PRC-011 | 39.14 does not propose, 39.16 does | yes | `pricing.test.ts` "exactly +3 % on a product with a loss rate…" |
| K-PRC-011 | Overflow returns errors in core and `invalid_input` in db | yes | core "overflow returns an error result"; db "floor at every save" |
| K-PRC-011 | 7 777 777 refused, 6 310 000 accepted | yes | db "whole cents only" |
| K-PRC-011 | All vectors still pass | yes | core 422 green. I also ran the 14 `cost_change` vectors through the new rounded rule, and all 14 agree with `expected.propose` |
| K-PRC-012 | Ready label with lot and bin QR; blocked then bound; no duplicate | yes | `labels.test.ts` "bin refill queues the shelf label (review F2)" |
| K-PRC-013 | Cashier opens Étiquettes, prints, weighs, no template save; manual tab minimum | yes | `LabelsScreen.test.tsx`, `Calculator.test.tsx` |
| K-PRC-013 | No-price review card | no | Left open with a recorded reason (needs DS). Accepted as NIT |
| K-PRC-014 | Cashier nav test, stub removed | yes | `auth.test.tsx:195` |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | The refill label is a new `label.queued` in the same append as `container.filled`. No event is rewritten. A price validation after a refill adds `label.bound`. My probe (fill, print, refill, weighed label, price change) ends with store `verify()` `{ok:true}` |
| 2 | Sale never waits on the network | ok | The fixes are all local commands. No sale path changed |
| 3 | Frozen price snapshots | ok | In my probe, a price change after a refill rebinds only the unprinted shelf job. The printed job keeps `snap-tom`, and the weighed job keeps its weighing-time snapshot. `reprint` is unchanged |
| 4 | Scale weight unmodified | ok | `queueWeighedLabel` is unchanged. Only the role widened |
| 5 | Rounding up, margin at or above target | ok | Engine math is unchanged inside `guard`. The 59 rounding tests and the property test are green. The whole-cent check does not interact with the step rounding of proposals (step values are whole cents) |
| 6 | FEFO allocation, bulk bin lot | ok | `fillContainer` fill semantics are unchanged. The label carries the new fill's lot |
| 7 | No grid reorder during open ticket | not applicable | Untouched |
| 8 | No out-of-stock product in a top slot | not applicable | Untouched |
| 9 | Lot and expiry required for packaged goods | ok | Receiving validation is untouched |
| 10 | No deletion path, no customer data | ok | No delete path was added |

Delivery validation: `proposeFor` now returns `null` on any pricing error, overflow included. It no longer throws, so it cannot abort `validateDelivery`. Roles: `label.print` is the only change. Template save still needs `settings`, and price validation still needs `price.validate`.

## F3 tolerance analysis

Rule: let `diff = |n − o|` and `slack = max(diff − 1, 0)`. The rule proposes when `slack / (o + ½) > 3 %`.

Soundness: each exact cost is within ½ micro of its rounded value. When the exact change is at most 3 %, the rounded diff is at most `0.03·O + 1`, and `O ≤ o + ½`, so the rule never proposes. An exact 3 % change therefore never proposes, whichever way the two costs rounded.

Sweep probe: 7 parcel configurations (1 kg to 100 kg, loss 0 to 15 %, approach 0 to 2.5 %), cent-granular prices from 0.50 € to 300 €, 119 812 pairs around ±3 %.
- False positives (exact ≤ 3 % that proposes): 0.
- Exact ±3 % cases: 602. The old strict rule on rounded costs proposed in 234 of them. The new rule proposes in none.
- False negatives (exact > 3 % that does not propose): 46. All are 100 kg parcels under about 0.70 €/kg, where the change exceeds 3 % by about 1 micro per kg (for example 5.33 → 5.17 € per 100 kg). The miss is below 0.002 % of the cost. I judge this an acceptable trade-off against the spec's "strictly above 3 %".

## Findings

### R2-F1 [MINOR] Refilling a bin from the same lot after printing queues an identical label

- Where: `packages/db/src/kilo/label-queue.ts:110-146` (`labelDraftForRefill`). It deduplicates only against unprinted shelf jobs of the same product and lot.
- Reproduction (probe):
  1. Fill BINP with `tom1`.
  2. Print the queued label.
  3. Fill BINP with `tom1` again.
  4. A new ready shelf job appears, with the same lot, the same price and the same content.
- Expected: no new label when the bin's current lot and the price in force have not changed. The printed label is still correct.
- Actual: every refill from the same reserve lot adds one label to the queue. In a bulk store that refills daily from one sack, this is queue noise and wasted labels. The brief's rule was followed as written, so this is a spec refinement, not a bug.
- Suggestion (next milestone): also skip when the latest printed shelf job for the product has the same lot and the same effective snapshot.

### R2-F2 [MINOR] The upper edge of the F3 tolerance is not pinned by a test, and the production rule is not run against the vectors

- Where: `packages/core/src/pricing/pricing.test.ts:371-395`.
- Mutation: widening the slack from 1 to 3 micros (`diff - 3n`) leaves all 423 core tests and all db tests green. The "just above" cases differ by about 1 100 micros and 10 micros.
- The golden `cost_change` vectors run only through `costChangeProposes`. Production uses `costChangeProposesRounded`. My check shows all 14 vectors agree with it, but no test enforces that.
- Suggested test:
  - `costChangeProposesRounded(100_000_000, 103_000_002)` is true: diff 3 000 002, slack 3 000 001, above 3 % × 100 000 000.5 = 3 000 000.015;
  - `costChangeProposesRounded(100_000_000, 103_000_001)` is false: slack 3 000 000;
  - the first assertion kills the slack-3 mutation;
  - a loop runs the `cost_change` vectors through the rounded rule.

### R2-F3 [NIT] Wrong comment in the core test

- `pricing.test.ts:378`: the comment reads « 39.16 -> 3 994 898 or so ».
- The real cost is 39 160 000 / 9.8 = 3 995 918 micros. The test then uses 3 995 000, which is neither value.
- Use the real cost, or drop the figure.

### R2-F4 [NIT] `fillContainer` has no role check and now writes a label job

- `commands.ts:885`. Since M1, any role can create and fill a container. My probe confirms that a cashier `createContainer` succeeds.
- Every role now holds `label.print`, so the queued label grants nothing new.
- If a role without `label.print` is ever added, the refill would queue labels on its behalf. A guard (or an explicit decision that filling is open to all roles) would make this deliberate.

### R2-F5 [NIT] F11 review-card « 0,00 € » still open

The plan records it: it needs `PriceReviewCard.oldPrice` to become optional (design-system-agent).

## Fix tasks

None required for APPROVE. Follow-ups suggested for M4 or a later task:

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| (follow-up) | backend-builder | sonnet | R2-F1, R2-F2, R2-F3 | `pnpm --filter @kilo/core test && pnpm --filter @kilo/db test`, with a same-lot refill-after-print test, tolerance-edge tests at +2 and +1 micro, and the vectors run through `costChangeProposesRounded` |
| (follow-up) | design-system-agent then frontend-builder | sonnet | R2-F5 | `pnpm --filter @kilo/design-system test && pnpm --filter @kilo/desktop test` |

## Probes run

Probes ran on a `git archive` copy of 8e253f5 in the scratchpad, not in the repo.

- F3 sweep over 119 812 pairs: results are in the tolerance analysis above.
- Golden `cost_change` vectors through the rounded rule: 14 of 14 agree.
- Refill probe: fill, print, refill with the same lot, weighed label, then a manual price change.
  - The same-lot refill requeues a label (R2-F1).
  - The price change rebinds only the unprinted shelf job. The printed and weighed jobs keep their snapshots.
  - `verify()` returns `{ok:true}`.
- `setManualPrice(new, 6_000_000, {costMicros: MAX_SAFE_INTEGER})` returns `invalid_input`.
- `setManualPrice(new, 6_000_000, {costMicros: 2^50})` returns `below_floor`. That is a real floor result, not a throw and not a silent skip.
- `setManualPrice(new, 6_000_005)` returns `invalid_input`.
- Mutations, one at a time, each detected:
  - strict rule on rounded costs in `proposeFor`: 1 db test fails;
  - refill draft dropped: 4 fail;
  - whole-cent check removed from `adjustProposal`: 1 fails;
  - `floorOverflows` check removed: 1 fails;
  - slack 1 → 0: 1 core test fails.
- One mutation survived: slack 1 → 3 (R2-F2).
- Boundaries:
  - K-PRC-011 and K-PRC-012 changed only `packages/core` and `packages/db`;
  - K-PRC-013 and K-PRC-014 changed only `apps/desktop/src`;
  - orchestrator commits changed only `docs/plans` and the test report.
- Design-system grep over the added lines in `apps/desktop/src` (hex, rgb, px, `style={`, raw `<button>` or `<input>`): no hits. New strings go through i18n keys (`labels.unit.piece`, `labels.vatSuffix`).

## Open questions for the human

These are carried from round 1, still unanswered, with the orchestrator defaults applied:

1. F6: must a manual or adjusted price be a multiple of the store step? The current default requires whole cents only.
2. F7: do you accept deferring the « contrôle de stock » marker in Retours to M4?
3. R2-F1: should a refill from the same lot, with an unchanged price, skip the bin label?
