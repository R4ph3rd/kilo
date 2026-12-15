# M3 pricing and labels: test report

Run: branch `kilo/m3-pricing-labels` at 87cfd48 (after K-PRC-010), fresh worktree, PostgreSQL 16 with `KILO_TEST_DATABASE_URL` set, port 4173 free before e2e.

| Stage | Command | Exit | Result |
| --- | --- | --- | --- |
| install | `pnpm install --frozen-lockfile` | 0 | OK |
| lint | `pnpm lint` | 0 | clean |
| typecheck | `pnpm -r typecheck` | 0 | clean |
| format | `pnpm exec prettier --check .` | 0 | clean |
| core | `pnpm -r test` | 0 | 419 passed |
| design-system | `pnpm -r test` | 0 | 362 passed |
| db | `pnpm -r test` | 0 | 325 passed, 1 skipped (`synthetic.test.ts:67`, needs the generated `store_year_bulk.jsonl.gz`; ENV, as in M2) |
| server (memory and PostgreSQL) | `pnpm -r test` | 0 | 191 passed |
| desktop | `pnpm -r test` | 0 | 214 passed |
| build | `pnpm build` | 0 | OK |
| Python analytics | `cd analytics && uv run pytest -q` | 0 | 136 passed |
| Tauri | `cargo check` in `apps/desktop/src-tauri` | 0 | OK |
| e2e (Playwright, Chromium) | `pnpm e2e --trace off` | 0 | 18 passed (also 18/18 twice in a row at the K-PRC-007 merge) |

Golden vectors: every fixture in `analytics/fixtures/` regenerates byte-identical (checked by analysis-agent and again by the orchestrator for pricing, checkout and scoring). `pricing_vectors.json` has 116 cases, all reproduced exactly by `packages/core/src/pricing/pricing.test.ts` (118 tests on the file, plus a property test for invariant 5). `checkout_vectors.json` 87/87 in `pos/vectors.test.ts`. `scoring_vectors.json` has no consumer in core yet (scoring is a later milestone).

## Acceptance criteria to tests

| Criterion | Test |
| --- | --- |
| 100+ pricing vectors, spec examples, hierarchy, threshold under/at/over (K-ANA-004) | `analytics` pytest; `pricing_vectors.json` 116 cases |
| Cost, price, step rounding up, real margin, floor, rule resolution, threshold; margin ≥ target (K-PRC-001, invariant 5) | `core/pricing/pricing.test.ts` (vectors, property "rounded is a step multiple, >= computed, and margin >= target", "exactly 3 % does not propose, above does") |
| Template model, defaults, builders, EAN-13 with embedded price, mandatory fields, LabelPrinter port (K-PRC-002) | `core/labels/*.test.ts` ("refuses hiding mandatory fields", "weighed: weight unchanged, price matches the till rule, EAN round-trips", repack and shelf cases) |
| DS label components from template props, blocked queue item, review card actions, TicketLine marker, type tokens (K-DSY-012, K-DSY-013) | design-system tests and stories |
| R3-F1, R3-F2, R3-F6 (K-PLT-034) | `db/pos-commands.test.ts` |
| Rules by events, proposals on >3 % or no price, accept/adjust/ignore, floor refusal with minimum, old price kept until validation, history and weekly margin (K-PRC-003) | `db/pricing.test.ts` ("lentils and tomatoes … 6.30 and 3.95", "ignore records price.rejected; only a further change above 3 % proposes again", "keeps selling at the old snapshot until validation (invariant 3)", "lists costs and prices, and the real margin per ISO week") |
| Print queue, blocked then bound, label.printed snapshot, reprint, templates, shelf weighing; invariant 3 (K-PRC-004) | `db/labels.test.ts` ("an M1 job without snapshot is blocked, then bound …", "print, validate a new price, reprint: the reprint shows the original price", "refuses a template without the mandatory fields", "queues a weighed label with the grams as read") |
| Parcel price with parcel cost and engine floor (K-PRC-008) | `db/pricing.test.ts` parcel-cost test |
| Prix screen: calculator, rules, queue, history (K-PRC-005, K-PRC-009, K-PRC-010) | `desktop/features/pricing/pricing.test.tsx`, `Calculator.test.tsx` |
| Étiquettes screen: one-tap print, blocked link, templates with preview, reprint snapshot, shelf weighing, repack (K-PRC-006, K-PRC-009, K-PRC-010) | `desktop/features/labels/LabelsScreen.test.tsx` |
| Closing screen past Paris midnight, stock-check marker (K-POS-020) | `desktop/features/pos` tests |
| M3 acceptance (a) parcel price < 10 s, (b) cost rise → proposal → print → frozen, (c) blocked new product label → printable, (d) floor refusal (K-PRC-007) | `apps/desktop/e2e/m3-acceptance.spec.ts`: (a) 4 user steps in 82-84 ms, scenarios 1.9 to 3.2 s |

No criterion is without a test, so no test-gap task was created.

## Fixed during the build (before this run)

- e2e runs between the K-PRC-005 and K-PRC-007 merges were served by a stale preview server from a finished agent's worktree on port 4173. It was stopped; the full e2e then passed 18/18 twice on a fresh build. Briefs now tell agents to stop preview servers they start.
- K-PRC-010: the confirmation toast after the last accepted proposal and the print banner after printing were lost.

## Open items

- (a) is timed on automated steps; the "under 10 seconds" goal has not been timed with a person on a device.
- `synthetic.test.ts:67` skips without the generated year fixture (ENV; could be generated in CI).
- Deferred minors listed in the plan ("Added during the build").

## Rerun after review round 1 fixes

Branch at the K-PRC-014 merge (K-PRC-011 to K-PRC-014 merged): typecheck, lint, format, build exit 0; core 422, design-system 362, db 330 + 1 skipped (same ENV skip), server 191, desktop 216; Python 136; e2e 18 passed (no other preview server on port 4173). `cargo check` not rerun (no `src-tauri` change since the first run).
