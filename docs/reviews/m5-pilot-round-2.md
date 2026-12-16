# Review: m5-pilot, round 2

- Reviewer: reviewer (opus)
- Branch: kilo/m5-pilot (origin) against origin/claude/vibrant-rubin-wv6b4n
- Commit reviewed: 0662640 (fix diff `1af1c4e...0662640`, 27 files; regression scope `ea4b112...0662640`)
- Date: 2026-12-16

## Verdict

APPROVE

All eight round 1 findings are closed, including the MAJOR one. CI run 49889150032 on 0662640 ran M5 test C and the backup and restore of test B against a real PostgreSQL. I reproduced every test count and mutated each new rule: the new tests fail when the rule is broken. What remains is two MINOR and two NIT findings, none of which changes behaviour on a recommended install.

## Verification run by the reviewer

Fresh worktree of 0662640 (local branch `review/m5-pilot-round-2`). PostgreSQL 16 was already running on localhost:5432. Env: `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`. Before e2e, no `vite preview` or server process was running, and no `kilo`, `kilo_owner` or `kilo_app` existed. Afterwards, none was left.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm --filter @kilo/core test` | pass | 646 passed |
| `pnpm --filter @kilo/design-system test` | pass | 376 passed |
| `pnpm --filter @kilo/db test` | pass | 457 passed, 1 skipped |
| `pnpm --filter @kilo/server test` | pass | 332 passed (322 in round 1, plus the K-PLT-068 tests) |
| `pnpm --filter @kilo/desktop test` | pass | 332 passed. Three full runs green, two of them concurrent with other suites, plus three concurrent runs of the three formerly flaky files (57/57 each). |
| `uv run pytest` (analytics) | pass | 166 passed |
| `pnpm build` | pass | |
| `node apps/server/dist/verify-archive.js` | exit 2 | usage, as expected |
| `playwright test --trace off` (CI=1, PW_CHROMIUM_PATH, both PG URLs) | pass | 29 passed in 4.1 min. A ✓, B ✓ with `WARNING: --without-app-role`, C ✓ (2.8 min) |
| GitHub Actions run 49889150032 (head 0662640) | success | `checks`: core 646, design-system 376, db 457+1 skipped, server 332, desktop 332, pytest 166. `e2e` (job 153748791141): `psql` 18.7 present; `m5-acceptance.spec.ts` A ✓, B ✓ preceded by `WARNING: --without-app-role: grants to kilo_app are skipped.`, C ✓ « guided install, trial dataset, one sale » (1.6 min); 29 passed |

## Round 1 findings

| Finding | Status | Evidence |
| --- | --- | --- |
| F1 MAJOR, no PostgreSQL in the CI e2e job | closed | `.github/workflows/ci.yml` e2e job: a `postgres:17` service with healthcheck, both URLs, and a `psql` check step. The CI log of run 49889150032 shows C passed, not skipped, and B ran the backup and restore. `docs/harness/CI.md` is updated. |
| F2 MINOR, failure path of `verifyAppendOnly` untested | closed | `setup.integration.test.ts`: an extra `GRANT UPDATE ON events` makes `verifyAppendOnly` reject, and apply returns 500 with `failedStep: 'verifyAppendOnly'`. A `default_transaction_read_only` role gives `25006`, which is not swallowed. Mutation `throw err` to `void err` at `setup.ts:450`: both tests fail. |
| F3 MINOR, recommended mode resets any existing role | closed | `roleRefusal` refuses the connecting administrator, superusers, CREATEROLE roles and owners of other databases. The precheck marks the item `fail` and `/setup/plan` and `/setup/apply` return 400. The `warn` message now says the password will be replaced. Both new keys are in `SETUP_MESSAGE_KEYS` and translated in `fr.ts` (msg and hint); I checked all 23 keys. Probe and mutation below. |
| F4 MINOR, restore grants only to `kilo_app` | closed | `restore.ts`: `--app-role <name>`, else the user of the configured `databaseUrl` when it differs from the owner, else `kilo_app`. For another name, `replayAppGrants` runs (same code as the installer). `restore-app-role.integration.test.ts` restores with a custom role, then the server writes as that role and UPDATE gives 42501. Mutation (replay removed): the test fails. |
| F5 MINOR, trial PINs undocumented | closed | Runbook §9 « Comptes d'essai » table with names, roles and PINs matching `pilot_*.json`. Checklist M5-8 added. After a load the panel shows the « Comptes d'essai créés » table and the `provisional-m58` notice. |
| F6 MINOR, app-wide clock override with nothing blocking | closed (see F1 and F3 below) | `LoadBlocker` portals a modal `Dialog` and sets `inert` on every other body child for the whole load. `setClockOverride(null)` runs in `finally`. Tests: blocker present, container inert, Escape ignored, unblocked afterwards. The clock is real again after success and after failure. Mutations (no `inert`; no reset in `finally`): the tests fail. |
| F7 MINOR, stale runbook paragraph | closed | « À vérifier » is gone. I checked the quoted labels against `fr.ts`: `trial.kind`, `trial.confirm.title`, `trial.done`, `trial.failed`, `trial.active`, `trial.notEmpty`, `settings.users.changePin`. One imprecision remains (F1 below). |
| F8 NIT, checklist wording and order | closed | M5-3 now says « Kilo backup file (canonical JSON lines …) ». M5-5 has moved after M5-4. M5-8 sits between M5-5 and M5-6, which is fine. |

## Acceptance criteria (fix wave)

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-067 | e2e job with `postgres:17`, both URLs, client tool; CI.md; C passed in the CI log | yes | CI log above |
| K-PLT-068 | F2 negative tests; F3 refusals with fail precheck and 400 from plan and apply, warn message; F4 custom app role restore and sync | yes | Integration tests and mutations; HTTP probe |
| K-PLT-069 | Modal, non-dismissable progress dialog; clock cleared in `finally`; accounts listed with a compact M5-8 notice; tests | yes, with F3 (NIT) | `pilotDataset.test.tsx` « trial load blocking and accounts », « clock after the trial load » |
| K-PLT-070 | §9 matches the screen; no « À vérifier »; M5-8 in the summary table; prettier | yes, with F1 (MINOR) | `docs/pilot/runbook.md:245-292,390` |
| K-PLT-071 | Root cause, no loosened assertions, stability | yes | `useScanner` now updates the callback in a layout effect (a real race: a scan between commit and passive-effect flush ran the stale closure). A new test fails when it goes back to `useEffect`. `burst()` freezes `Date.now` for one synthetic burst, the same clock `useScanner` reads, so the 50 ms rule stays covered by `useScanner.test.tsx`. `asyncUtilTimeout` is 8 s, below the 15 s test timeout. No retries and no skips. The SaleScreen and LabelsScreen tests now wait for the stored state or re-query after a re-render. Stability runs are above. |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | No new business write path. Restore still inserts into an empty database only; the grant replay is additive. The append-only verifier is now tested both ways. The trial clock can no longer stamp an operator action with a past time while the load runs (the shell is inert). |
| 2 | Sale never waits on the network | ok | e2e A green locally and in CI. The scanner change only moves when the callback ref is updated. |
| 3 | Frozen price snapshots | ok | Unchanged. The clock test checks that a price snapshot after the load carries the real time. |
| 4 | Scale weight unmodified | ok | Unchanged. The SaleScreen weighed-label test is only better synchronised; its assertions are unchanged. |
| 5 | Rounding up, margin at or above target | ok | Unchanged; core 646 green |
| 6 | FEFO allocation, bulk bin lot | ok | Unchanged; db 457 green |
| 7 | No grid reorder during open ticket | ok | Unchanged |
| 8 | No out-of-stock product in a top slot | ok | Unchanged |
| 9 | Lot and expiry required for packaged goods | ok | Unchanged |
| 10 | No deletion path, no customer data | ok | The new product code only does SELECT, GRANT (replay) and the existing ALTER ROLE password on an accepted role. DROP and REVOKE appear only in test teardown on throwaway names. The trial accounts are fictitious staff. |

## Design system

I grepped every non-test file changed under `apps/desktop/src/` since `ea4b112`. There are no hex or rgb colours, pixel literals, inline styles, or raw `button`, `input`, `select` or `textarea` elements. The trial panel uses `Dialog`, `Banner`, `DataTable` and `ProvisionalNotice`. The blocking mechanism (portal plus `inert`) is a behaviour, not a copy of a component. The plan defers a buttonless `Dialog` variant and a `ProgressBar` to M6, which is acceptable for the pilot. The new strings go through i18n keys.

## Findings

### F1 [MINOR] Runbook and plan describe the blocking dialog's buttons inaccurately

- Where: `docs/pilot/runbook.md:258` (« son bouton reste grisé « Patientez » »). `docs/plans/m5-pilot.md:129` (« two disabled « Patientez » buttons »). The code is at `apps/desktop/src/features/settings/TrialDatasetPanel.tsx:78-85`.
- Reproduction: read the code. `Dialog` always renders a secondary (cancel) button and a primary button. Only the primary has `confirmDisabled`. The secondary « Patientez » is enabled, gets focus on open, and does nothing when clicked (there is no `onCancel`).
- Expected: the runbook says « deux boutons « Patientez » sans effet » (or the dialog shows one disabled button), and the plan note says the same.
- Actual: a trainer reading the runbook expects one greyed-out button and sees two, one of them looking active. There is no behaviour impact: clicking it does nothing. This goes away with the M6 buttonless `Dialog` variant already planned.

### F2 [MINOR] Restore silently falls back to `kilo_app` when the configured app user is not a plain identifier

- Where: `apps/server/src/restore.ts:155-165` (`roleOfUrl`) and `:197-200`.
- Reproduction (by reading): a custom install whose `databaseUrl` user is, for example, `KiloApp` or `kilo-app`. `roleOfUrl` returns `undefined`, and `appRole` becomes `kilo_app`. If `kilo_app` exists on that PostgreSQL (another Kilo database, or an earlier recommended install), the restore succeeds with the grants given to `kilo_app`. The configured account gets none, and the server then fails on its first query.
- Expected: when the configured user cannot be used, stop with a usage error that names it and suggests `--app-role`, rather than picking `kilo_app`.
- Actual: the installer only creates identifiers matching `IDENT`, so only hand-made custom installs are exposed, and `--app-role` is a workaround. The runbook could say so.

### F3 [NIT] The blocker's `inert` covers only the body children present when the load starts, and the jsdom test checks the attribute only

- Where: `TrialDatasetPanel.tsx:68-76`. Test at `pilotDataset.test.tsx` (« covers the app … »).
- Notes: a portal or toast appended to `body` during the load would not be inert. `inert` does not stop `window` keydown listeners. Today no `useScanner` consumer is mounted on Réglages, so a scan during the load reaches nothing. jsdom does not implement `inert`, so the test proves the attribute, not that clicks are refused. e2e C does not try to navigate during the load. This is acceptable for the pilot. The M6 « shared app-blocking mechanism » should also gate global key listeners.

### F4 [NIT] `roleRefusals` fails open on any error

- Where: `apps/server/src/setup.ts:198-219` (`catch { return []; }`).
- Notes: this is not a hole. The `precheck` step of apply re-runs `runPrecheck`, which marks the same roles `fail` and stops before any `ALTER ROLE`. A comment saying so would help the next reader.

## Fix tasks

None required for APPROVE. Suggested follow-ups for M6 (none blocks the release):

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| (M6) | design-system-agent then frontend-builder | sonnet | F1, F3 | Buttonless blocking `Dialog` variant and `ProgressBar` (already in the plan's M6 deferral). The trial blocker uses them and also suspends global key listeners. `pnpm --filter @kilo/desktop test`. Runbook §9 updated (build-agent, haiku). |
| (M6) | backend-builder | haiku | F2, F4 | `runRestoreCli` returns usage (exit 2) naming the configured user when `roleOfUrl` rejects it and no `--app-role` is given. Unit test in `restore-app-role.integration.test.ts`. Add a comment at `roleRefusals`. `pnpm --filter @kilo/server test`. |

## Boundaries

Every fix commit stays inside its owner's paths. K-PLT-067 (03b4776): `.github/` and `docs/harness/CI.md`. K-PLT-068 (4c0ed11): `apps/server/`, `packages/core/src/setup/`, `docs/modules/platform.md`, and `apps/desktop/src/i18n/fr.ts` for new message keys only, as the brief allows. K-PLT-069 (c252687) and K-PLT-071 (fb32860): `apps/desktop/src/` only. The one product change, in `useScanner.ts`, is the declared minimal race fix. K-PLT-070 (eb815ce): `docs/pilot/runbook.md` only. The orchestrator made the checklist, plan and STATUS edits in its own paths. No new dependency: the lockfile is unchanged, and `react-dom`'s `createPortal` was already a dependency.

## Probes run

- Server in setup mode from `apps/server/dist/main.js` (scratch `KILO_CONFIG`, port 3917, stopped afterwards). `POST /setup/plan` in recommended mode:
  - `ownerRole: "kilo_test"` returns 400 « role refused (kilo_test: ownsDatabases) ».
  - `appRole: "kilo_setup_admin"` (the administrator) returns 400 « administrator ».
  - The same name for owner and app, and an upper-case name, both return 400 « invalid database or role names ».
  - `/setup/precheck` with `ownerRole: "kilo_test"` returns `ok: false`, with `ownerRoleExists` at level `fail` and reason `ownsDatabases`.
- Mutations, each reverted (`git status` clean afterwards). Each one made the named tests fail:
  - `verifyAppendOnly` swallows errors: 2 tests fail.
  - `roleRefusal` without the CREATEROLE rule: 1 unit test and 1 integration test fail.
  - Restore without `replayAppGrants`: the custom-role restore test fails.
  - `useScanner` back to `useEffect`: the new race test fails.
  - Trial blocker without `inert`: the blocking test fails.
  - No `setClockOverride(null)` in `finally`: both clock tests fail.
- After the e2e and integration runs, no `kilo*` database or role was left other than `kilo_test` and `kilo_setup_admin`.

## Open questions for the human

- None blocking. Following the 2026-12-16 rule, fiscal and security questions stay deferred. The new M5-8 placeholder (public demo PINs) is applied and flagged « Décision provisoire » in the trial panel and in the runbook.
