# Review: m8-storefront, round 3

- Reviewer: reviewer (opus)
- Branch: kilo/m8-storefront, fixes 8fa6c51..54f695e (round 2 reviewed 8fa6c51)
- Commit reviewed: 54f695e
- Date: 2026-12-23

## Verdict

APPROVE

Round 2 left one MAJOR (F1) and two MINOR findings (F2, F3). All three are fixed, and I reproduced each fix. The fix diffs change two test files and two plan documents only. No product code changed, and I found no regression. No BLOCKER or MAJOR remains.

## Verification run by the reviewer

All runs were at 54f695e in /tmp/claude-0/s/018977975287/scratchpad/m8, and the tree was clean before and after (`git status --short` printed nothing). Logs are in /tmp/claude-0/s/018977975287/scratchpad/rv3/.

| Command | Result | Notes |
| --- | --- | --- |
| `vitest run src/features/pos/SaleScreen.test.tsx` (desktop), 20 runs in a row | pass | 20 of 20 green, 45/45 tests each time (`sale-1.log` to `sale-20.log`). Runs 1 to 6 overlapped with lint, typecheck and a copy of the repo, so the machine was under load |
| `pnpm --filter @kilo/desktop test`, twice | pass | 558/558 both times: once inside `pnpm -r test` (`all.log`) and once on its own (`desk2.log`) |
| `vitest run src/setup.integration.test.ts --reporter=verbose` (server, PG env) | pass | 12 passed, 0 skipped. Both new K-PLT-129 cases ran against Postgres |
| `pnpm lint` | pass | exit 0 |
| `pnpm typecheck` | pass | exit 0 |
| `pnpm -r test` (KILO_TEST_* PG env) | pass | core 714, design-system 604, server-launcher 22, db 507 (1 skipped), server 453 (2 skipped; round 2 had 451, and the two new cases make 453), store 40, desktop 558 |
| `uv run pytest` (analytics) | pass | 188 passed |
| desktop e2e (config copy on port 4593, `--trace off`, `PW_CHROMIUM_PATH`) | pass | 37 passed, 2 skipped. « M5 C » is skipped by design. The storybook test skipped only because my run directory had no `dist/` (it checks a path relative to the working directory). After I linked `dist/`, I reran `shell.spec.ts`: 3/3 passed, storybook included. That is the same as round 2's 38 passed and 1 skipped |
| store e2e (config copy on port 4731, desktop and Pixel 7) | pass | 20 passed |

I did not run `playwright install`. The e2e harness resolves the fixtures, the server and `dist/` relative to the working directory. So I ran it from a scratch directory, /tmp/claude-0/s/018977975287/scratchpad/rv3/run/d/w, with symlinks to `analytics/`, `apps/server` and `apps/desktop/dist`. That kept screenshots and results out of the checkout.

## Round-2 findings

| R2 | Fix | Status | Evidence |
| --- | --- | --- | --- |
| F1 [MAJOR] flaky recovery tests | K-POS-038 (4d25f3f) | resolved | The new helper `recoverFromBanner` (`SaleScreen.test.tsx:35-39`) clicks « Récupérer le ticket », waits until the old banner is detached, then runs `findByTestId('ticket-panel')` on the remounted till. All five call sites use it (`:642`, `:659`, `:683`, `:702`, `:725`). The assertions are unchanged, so the tests are as strict as before. Test 1 still asserts that no new banner appears (`queryByTestId('recover-banner')` is null). 20 file runs and 2 suite runs were all green. Round 2 saw 2 failures in about 12 runs |
| F2 [MINOR] delete-check coverage | K-PLT-129 (ff8c1db) | resolved | There are two new PG cases. (a) A well-formed `schema_migrations(name)` table with only `0001_init.sql`: the query runs, finds no row, and the request is refused with 400. The row is still there afterwards. (b) A real install under the custom name `shop_<sfx>`, followed by a delete from a controller with no config file: 200, `deleted: true`, and the database and both roles are gone. Mutation check, run on a scratch copy at /tmp/claude-0/s/018977975287/scratchpad/rv3/m8copy: dropping `name = '0001_events.sql' AND` from the marker query (`setup.ts:722`) makes case (a) fail. Making the marker always false (`rowCount! < 0`) makes case (b) and the K-PLT-126 case fail. The tests catch both regressions |
| F3 [MINOR] M8-15 row | 9e84854 | resolved | `post-mvp-checklist.md:82` now names `cancelledLineIndexes`, `lineDiscounts` and `ticketDiscount` as optional `sale.abandoned` fields from K-POS-036. It says their fiscal treatment is part of the M8-15 review. The status stays PLACEHOLDER |
| F4 [NIT] legacy abandonment banner and ticket disagree | none | carried | Unchanged and documented in pos.md. It only affects tickets abandoned before the upgrade on the same business day |
| F5 [NIT] bulk stat relies on French slug words | none | carried | Unchanged. M9 candidate |
| F6 [NIT] agent-internal merge commits | none | carried | There are no new ones in 8fa6c51..54f695e. The two merges in this range (`2df31ee`, `54f695e`) are orchestrator merges named after their tasks |

## Boundaries

| Commit | Files | Owner | In paths |
| --- | --- | --- | --- |
| 4d25f3f K-POS-038 | `apps/desktop/src/features/pos/SaleScreen.test.tsx` | frontend-builder | yes |
| ff8c1db K-PLT-129 | `apps/server/src/setup.integration.test.ts` | backend-builder | yes |
| 9e84854, 5d999f9 | `docs/plans/…`, plus the round-2 review file | orchestrator | yes. The round-2 review in `docs/reviews/` was written by the reviewer and committed by the orchestrator |

## Invariants

The changes since round 2 touch tests and docs only. The round-2 evidence for the product code at 8fa6c51 still holds, because no product file changed (`git diff --stat 8fa6c51..54f695e`).

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | No event or payload code changed. The recovery tests that call `store.verify()` still pass. FISCAL: the new fields are now recorded in M8-15 |
| 2 | Sale never waits on the network | ok | Unchanged. Desktop e2e « M5 A: ten tickets sold with the network cut » passed |
| 3 | Frozen price snapshots | ok | Unchanged. The « Prix modifié » recovery tests pass |
| 4 | Scale weight unmodified | ok | Unchanged |
| 5 | Rounding up, margin at or above target | n/a | No pricing change. Core 714 tests pass |
| 6 | FEFO allocation, bulk bin lot | ok | Unchanged |
| 7 | No grid reorder during open ticket | ok | Unchanged |
| 8 | No out-of-stock product in a top slot | ok | Unchanged |
| 9 | Lot and expiry required for packaged goods | ok | Unchanged |
| 10 | No deletion path, no customer data | ok (scoped exception M8-14) | The installer delete path is unchanged and now has tests on both marker branches. Case (a) shows a non-Kilo database that has migrations is refused, and nothing is dropped |

## Design system

No UI files changed in this round. There is nothing to grep beyond the round-2 result.

## Findings

### F1 [NIT] The new refusal test leaves a temporary directory behind

- Where: `apps/server/src/setup.integration.test.ts:262` (`mkdtemp`). The custom-name case at `:307` does the same.
- Detail: the directory is never removed. The other cases in this file follow the same pattern, so this is consistent with existing code. It is harmless in CI.

### F2 [NIT] Stale databases on the local test Postgres

- Where: the local `kilo_setup_admin` cluster has `kilo_a_933e34d8`, `kilo_a_933e34d8_archive_20261217_1030`, `kilo_a_e32a191b` and `kilo_a_043d89f5`.
- Detail: their names are from the archive era (2026-12-17), before K-PLT-126. The new cases (`other_*`, `shop_*`) left nothing behind, including during my mutation runs where tests failed. This is environment hygiene, not a product issue.

Round-2 NITs F4 to F6 are carried as described above.

## Fix tasks

None required for APPROVE.

## Probes run

- **Flakiness under load:** six of the 20 `SaleScreen.test.tsx` runs overlapped with `pnpm lint`, `pnpm typecheck` and a 480 MB copy of the repo. All of them were green.
- **Mutation of the delete check** (scratch copy, PG env), both caught:
  - Marker without the name filter: the K-PLT-129 refusal case fails.
  - Marker never true: the K-PLT-129 custom-name case and the K-PLT-126 case fail.
- **Leftover check** after the PG runs: no `other_*` or `shop_*` database remains.
- **Scope check:** `git show --stat` for each commit in 8fa6c51..54f695e (table above).
