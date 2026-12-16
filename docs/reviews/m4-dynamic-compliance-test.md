# M4 dynamic register and compliance: test report

Run: branch `kilo/m4-dynamic-compliance` at 57a9676 (after K-POS-024), fresh worktree, PostgreSQL 16 with `KILO_TEST_DATABASE_URL` set, port 4173 free before e2e.

| Stage | Command | Exit | Result |
| --- | --- | --- | --- |
| install | `pnpm install --frozen-lockfile` | 0 | OK |
| lint | `pnpm lint` | 0 | clean |
| typecheck | `pnpm -r typecheck` | 0 | clean (5 packages) |
| format | `pnpm exec prettier --check .` | 0 | clean |
| core | `pnpm --filter @kilo/core test` | 0 | 645 passed |
| design-system | `pnpm --filter @kilo/design-system test` | 0 | 372 passed |
| db | `pnpm --filter @kilo/db test` | 0 | 439 passed, 1 skipped (`synthetic.test.ts:67`, needs the generated `store_year_bulk.jsonl.gz`; ENV, as in M2 and M3) |
| server (memory and PostgreSQL) | `pnpm --filter @kilo/server test` | 0 | 241 passed |
| desktop | `pnpm --filter @kilo/desktop test` | 0 | 277 passed |
| build | `pnpm -r build` | 0 | OK |
| server runtime smoke | `node apps/server/dist/verify-archive.js` | 2 | usage, as expected (new CI step, K-PLT-042) |
| Python analytics | `cd analytics && uv run pytest` | 0 | 147 passed |
| Tauri | `cargo check` in `apps/desktop/src-tauri` | 0 | OK |
| e2e (Playwright, Chromium) | `pnpm e2e --trace off` | 0 | 25 passed (incl. `m4-acceptance.spec.ts` 6/6 and `compliance.spec.ts`) |

Golden vectors: pricing (116), scoring (134), closing (22) and checkout (87) regenerate byte-identical (analysis-agent, `git status` empty after regeneration). Core reproduces all of them (scoring in `pos/score` vector tests, closing in the fiscal closing golden test).

## Acceptance criteria to tests

| Criterion | Test |
| --- | --- |
| Scoring vectors 100+ with stock rules, zone sizes, cold start, weekday; closing vectors (K-ANA-005) | analytics pytest; `scoring_vectors.json` 134, `closing_vectors.json` 22 |
| Scoring, `selectDynamic`, `lowStock`, invariant 8 property, determinism (K-POS-021, 021b) | `core/pos/score` tests and vectors |
| Fiscal event types, grand totals, closure totals, canonical forms, signer (K-PLT-035, 035b) | `core/fiscal/*.test.ts`, `core/devices/signer` tests, closing golden test |
| DS: optional `oldPrice`, `RefundSelector` marker, `WeighingLabel` with `ean13`, `AuditCheckRow`, `AuditList` (K-DSY-014, 015) | design-system tests and stories |
| Grid inputs, parameters as settings, `grid.computed` replay, refund stock flag, < 500 ms on a year (K-POS-022) | `db/kilo/grid.test.ts` (incl. "recomputes the grid in under 500 ms on 365 days and 40 products", tiebreak test) |
| Z grand totals, signed month/year closures, refusals, key registration, late Z refused (K-PLT-036) | `db/kilo/closures.test.ts` |
| Signed tickets and refunds, fingerprint, DUPLICATA count, JET (K-PLT-041) | `db/kilo/tickets-jet.test.ts` |
| Chain audit local and server: tamper, delete, reorder, forge, broken totals; clean month < 5 s (K-PLT-037) | `core/fiscal/audit.test.ts`, `db/kilo/audit.test.ts`, `server/audit.test.ts` |
| Signed monthly archive, append-only, download, offline verification, tampered archives fail (K-PLT-038, 042) | `server/archive.test.ts`, verify-archive tests, CI smoke step |
| Store setup required, `store_not_configured`, no fallback name (K-PLT-039, 039b) | `db/kilo/store-setup.test.ts`, desktop gate tests, e2e (d) |
| Prices up to date everywhere, reprints, outdated label charged at current price, M3 follow-ups (K-PRC-015, 017) | `db/kilo/prices-everywhere.test.ts`, `labels.test.ts` |
| Dynamic zone UI, Rupture confirmation, low-stock badge, frozen grid while a ticket is open (property test), recompute triggers, Retours marker (K-POS-023) | `desktop/features/pos/DynamicZone.test.tsx`, e2e (a), (b) |
| Conformité screen, closures with confirmation, JET, archives, guided setup, production signer (K-PLT-040, 045) | `desktop/features/compliance/*.test.tsx`, `app/signer.test.ts`, `fiscal-wiring.test.tsx`, e2e `compliance.spec.ts`, e2e (c), (d) |
| Ticket document fiscal fields and text renderer (K-PLT-043) | `core/devices/ticket-text.test.ts` |
| Settings at a date, faithful duplicates (K-PLT-046, 047) | `db/kilo/settings.test.ts`, `desktop/features/compliance/duplicate-faithful.test.tsx` |
| Caisse dynamique settings, product low-stock threshold, JET of settings changes (K-POS-025) | `desktop/features/settings/DynamicSettings.test.tsx`, `db/kilo/tickets-jet.test.ts` (settings_changed) |
| Labels to replace, outdated label warning, « aucun », `ean13` on weighing labels (K-PRC-016, 018) | `desktop/features/labels/PrintQueue.replace.test.tsx`, `features/pos/outdatedLabel.test.tsx`, `printedLabel.test.ts`, e2e (e) |
| M4 acceptance (a) to (f), lot recall < 30 s (K-POS-024) | `apps/desktop/e2e/m4-acceptance.spec.ts` (recall measured about 130 ms) |

## Fixed during the build

- Golden vectors landed after core: K-POS-021b, K-PLT-035b.
- Store name required broke tests and e2e: K-PLT-039b.
- Built server could not import `@kilo/core` at runtime (exports pointed at TS source): K-PLT-042, with a CI smoke step.
- db and server tests failed without a core `dist` (vitest SSR resolver ignored the `source` condition): K-PLT-044.
- Heavy desktop tests timing out at 5 s under load: K-PLT-044 (`testTimeout` 15 s).
- `grid.computed` tie on equal timestamps: fixed in K-PLT-037.

## Open items

- ENV: the db synthetic test skip (`store_year_bulk.jsonl.gz` not generated in CI), unchanged since M2.
- The verify-archive CI smoke step checks only the runtime path; a fixture archive check could be added later.
- FISCAL choices from the agent reports are listed for the human packet in the plan (orchestrator decisions paragraph).

## Rerun after review round 1 fixes (a217c20)

| Stage | Exit | Result |
| --- | --- | --- |
| install, lint, typecheck, format | 0 | clean |
| core | 0 | 645 passed |
| db | 0 | 444 passed, 1 skipped (same ENV skip) |
| server (memory and PostgreSQL) | 0 | 258 passed |
| desktop | 0 | 287 passed |
| design-system | 0 | 372 passed |
| build, desktop bundle carries `0.4.0` | 0 | OK |
| `node apps/server/dist/verify-archive.js` | 2 | usage, as expected |
| analytics pytest | 0 | 147 passed |
| `cargo check` | 0 | OK |
| e2e | 0 | 25 passed |

Audit timing: the simulated month (6,000 tickets) audits in 3.3 s alone against a 5 s budget; it exceeded 5 s while several agents ran test suites in parallel. Watch it in CI.

Fix tasks merged: K-POS-026, K-POS-027, K-PLT-048, K-PLT-049, K-PLT-050, K-PLT-050b (Retours and Clôture also locked without a signing key), K-PLT-051, K-PLT-052, K-PLT-053; module docs updated (F10).

## Rerun after review round 2 fixes (K-PLT-054, K-POS-028)

Orchestrator run on the merged branch: typecheck, lint, format clean; core 645; design-system 372; db 447 + 1 ENV skip; server 262 (PostgreSQL, migration 0005); desktop 289 (twice in a row); analytics pytest 147; build OK; verify-archive smoke exit 2; e2e 25 passed.

Rerun after K-POS-029 (review round 3 fix): typecheck, lint, format clean; desktop 292; e2e 25 passed.
