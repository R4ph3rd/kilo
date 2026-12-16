# Review: m5-pilot, round 1

- Reviewer: reviewer (opus)
- Branch: kilo/m5-pilot (origin) against origin/claude/vibrant-rubin-wv6b4n
- Commit reviewed: 1af1c4e (diff `ea4b112...1af1c4e`, 110 files)
- Date: 2026-12-16

## Verdict

CHANGES_REQUESTED

The code meets the plan. Every product invariant holds. Backup and restore never overwrite or delete data, and I reproduced every test count the orchestrator gave. There is one MAJOR finding. The CI `e2e` job has no PostgreSQL, so the M5 browser acceptance (guided install, trial dataset, backup and restore on a blank workstation) is skipped or reduced on every push. The release gate therefore does not run the M5 end-to-end proof. The other findings are MINOR or NIT.

## Verification run by the reviewer

Worktree at 1af1c4e. PostgreSQL 16 was already running on localhost:5432 (I did not start it). Env: `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`. Before the e2e run, no `vite preview` process was running. Afterwards none was left, and no server process either.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm --filter @kilo/core test` | pass | 646 passed |
| `pnpm --filter @kilo/design-system test` | pass | 376 passed |
| `pnpm --filter @kilo/db test` | pass | 457 passed, 1 skipped |
| `pnpm --filter @kilo/server test` | pass | 322 passed, PostgreSQL integration included |
| `pnpm --filter @kilo/desktop test` | pass | 327 passed |
| `uv run pytest` (analytics) | pass | 166 passed |
| `pnpm build` | pass | |
| `node apps/server/dist/verify-archive.js` | exit 2 | usage, as expected |
| `cargo check` (src-tauri) | pass | |
| `playwright test --trace off` (PW_CHROMIUM_PATH, CI=1) | pass | 29 passed in 4.0 min. M5 C (install, trial dataset, sale) took 2.8 min. Ticket validation times were 129 to 171 ms. |
| `uv run python -m kilo_analytics.pilot` (clean copy of `analytics/`) | pass | `pilot_bulk.json` and `pilot_greengrocer.json` are byte-identical to the committed fixtures |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-DSY-016 | `ProvisionalNotice` built from tokens, with a story, indexed | yes | `ProvisionalNotice.tsx` reuses `kl-banner kl-tone-amber` and `Badge`. The CSS adds only `--space-*` tokens. It has an INDEX.md row and stories, and its tests pass. |
| K-ANA-008 | Two deterministic datasets, about 300 and 120 products, 28 days, documented schema | yes | Bulk store: 300 products, 2129 tickets, 24 closures. Regenerated identically (see above). Schema is in `analytics/README.md` and `fixtures/pilot_schema.json`. |
| K-PLT-055 | Setup mode, token, 401/403/429, precheck, recommended and custom plan, idempotent apply, append-only check, 0600 config, live switch | yes, with one test gap (F2) | Server probe (below): the token is 192 bits; 401 without a token; 403 after configure; plan validation works; the config is written with mode 0600; custom names get the migrations' grants replayed. `setup.test.ts` and `setup.integration.test.ts` pass. |
| K-PLT-056 | Backup with consistent snapshot, manifest and checksum; restore into an empty database only; audit; blank workstation pull equals the source | yes | Probe: backup to an existing file gives EEXIST, exit 1. Restore into a non-empty database gives exit 4 and "Nothing was written". Restore into a fresh database gives exit 0. A second restore gives exit 4. A tampered file gives a checksum error, exit 1. `backup.integration.test.ts` passes. I mutated the emptiness guard and the test failed. |
| K-PLT-057 | Loader through real commands, empty store only, trial flag journaled, stock and lots match | yes | `pilot-seed.test.ts` (4 tests) |
| K-PLT-058 | 7-step installer, provisional notice on steps 4 and 7, unit and e2e on a mocked API | yes | `installer.test.tsx`, `e2e/installer.spec.ts` (2 passed), and M5 e2e C against a real server |
| K-PLT-059 / 059b | Restore flow: pair, pull with count, audit, sign in; M5-1 notice; `register.replaced` journaled; reload-safe | yes | `restore.test.tsx` (12 tests), M5 e2e B |
| K-PLT-060 | Notices F1, F4, F6, F11, F12; trial dataset in Réglages with confirmation and header badge | yes | `provisional.test.tsx`, `pilotDataset.test.tsx`. Each notice is placed as the plan says (`ClosuresPanel:90`, `ComplianceScreen:53`, `ArchivesPanel:71`, `SaleScreen:608`, `StoreSetupGuide:99`, `App.tsx` badge). |
| K-PLT-061 / 061b | AC1 to AC5 automated | yes locally; partly in CI (F1) | Server `acceptance-m5.integration.test.ts` (two registers, simulated 4 h cut, zero loss and zero duplicates, tamper attempts, PostgreSQL triggers, backup to blank workstation). db AC2 recall is far below 30 s. Core AC4 asserts at least 50 cases, rounding, zero loss and a VAT change on one cost. e2e A/B/C. |
| K-PLT-062 | install.md and runbook.md written, commands work as documented | yes, one stale paragraph (F6) | I ran the backup and restore commands from runbook §5 and §6.1 with `KILO_CONFIG`. Exit codes match the documentation. |
| K-PLT-063 / 063b | Version 0.5.0 everywhere, CI picks up the new tests, `kilo-server.json` ignored | partly | 0.5.0 in root, `packages/db` and `KILO_SOFTWARE_VERSION`. `.gitignore` is correct. The `checks` job runs the server integration tests with the admin URL. The `e2e` job does not (F1). |
| K-PLT-064 | `register.replaced` JET kind, role-free command, `SyncStatus.received` | yes | `tickets-jet.test.ts`, `engine.test.ts` |
| K-PLT-065 | CLIs read the server config and use the owner URL; restore refuses when roles are missing; portable scripts; setup banner | yes | Probe: `backup` and `restore` used `migrationDatabaseUrl` from `KILO_CONFIG` with no extra variable. Restore without `kilo_app` gave exit 5 with instructions and wrote nothing. |
| K-PLT-066 | CORS for the app shells and configured origins; e2e passes without the shim | yes | Probe: a preflight from `tauri://localhost` gets 204 with the origin echoed. `https://evil.example` gets no CORS headers. `e2e/server.ts` `exposeServer` only forwards or aborts and no longer injects headers. `cors.test.ts` (7 tests). |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | New writes are events: the `register.replaced` tech.event and the trial flag through `setSetting`, which is journaled. Restore inserts rows as they are and audits each store. `verifyAppendOnly` runs its UPDATE, DELETE and TRUNCATE probes inside BEGIN/ROLLBACK, and the triggers block them anyway. AC3 tamper tests catch altered tickets and stock events locally and on the server. |
| 2 | Sale never waits on the network | ok | M5 e2e A: 10 tickets sold with the browser offline, all on the server exactly once after the network returns. Server AC1: two registers over a simulated 4 h cut. |
| 3 | Frozen price snapshots | ok | No change to snapshot or label code. The loader goes through `kilo` price commands. |
| 4 | Scale weight unmodified | ok | The loader passes gross and tare grams from the dataset to the real sale command. The scale path is unchanged. |
| 5 | Rounding up, margin at or above target | ok | `acceptance-m5.pricing.test.ts` asserts `meetsTarget` on every price vector, with steps 0.05 and 0.10. |
| 6 | FEFO allocation, bulk bin lot | ok | The loader uses the real receiving, fill and sale commands. `pilot-seed.test.ts` checks stock and lots against the fixture. AC2 recall matches the sale lines per lot. |
| 7 | No grid reorder during an open ticket | ok | Grid code is unchanged. The F11 compact notice renders in the ticket column with the other banners. |
| 8 | No out-of-stock product in a top slot | ok | Unchanged |
| 9 | Lot and expiry required for packaged goods | ok | Deliveries in the dataset carry lots and dates and go through the real receiving validation |
| 10 | No deletion path, no customer data | ok | Backup opens with `flag: 'wx'` (never overwrites). Restore refuses any non-empty Kilo table, before and inside the locked transaction. The installer only uses CREATE, ALTER and GRANT and drops nothing. The restore flag is a device-local UI flag, not data. Datasets are synthetic, with fictitious staff names and no customers. The only DROP is in the e2e test harness, on throwaway databases. |

## Spec cross-cutting acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| 4 h network cut, zero lost sale, zero duplicate | ok | Server AC1 (two registers on the pilot dataset); e2e A |
| Lot recall under 30 s | ok | db AC2 on both pilot datasets; M4 e2e (163 ms) |
| No alteration of a validated ticket or stock event | ok | Server AC3: local and server audit, push refused, PostgreSQL triggers |
| Pricing non-regression of at least 50 cases | ok | core AC4 |
| Cloud backup restored on a blank workstation | ok locally, partial in CI (F1) | Server AC5 integration; e2e B with PostgreSQL |

## Design system (new screens)

I grepped every changed file under `apps/desktop/src/`. There are no hex or rgb colours, pixel literals, inline styles, or raw `button`, `input`, `select` or `textarea` elements. Class names are only the type-scale utilities allowed by R-E2. The installer, restore and trial screens and the notices use indexed components only: Stepper via `StepIndicator`, `AuditList` and `AuditCheckRow`, `TextField`, `Select`, `SegmentedControl`, `Dialog`, `Banner`, `Badge`, `StatCard`. `SecretField` combines indexed primitives and does not copy an existing component. Every server `messageKey` has an `installer.msg.*` key in `fr.ts`. I checked all 21. The « Décision provisoire » notices are in place for M5-1 (restore), M5-2 (installer step 4), M5-3 (installer step 7) and M5-4 (Réglages, with the header badge), and for F1, F4, F6, F11 and F12.

## Security of the setup API and CORS

- The token is 192 bits from `randomBytes`. It is printed only on the console, compared in constant time, and failures are rate-limited per IP (429 with Retry-After). `/setup/status` is the only route without the token. Every route returns 403 once configured (probed).
- Identifiers are checked against `^[a-z_][a-z0-9_]{0,62}$`. DDL is built with server-side `format('%I', '%L')`. Data queries are parameterised. The administrator URL is never stored: `kilo-server.json` holds the app URL, the owner URL and the admin token, with mode 0600 (M5-2 placeholder, flagged in the UI). There is no Fastify logger, so request bodies are never logged.
- CORS: the origin is echoed only for the shell origins, local any-port and configured extras, with `Vary: Origin`. There are no credentials (bearer header only). A disallowed origin gets no CORS headers.
- See F3 for role names accepted by the API.

## Findings

### F1 [MAJOR] The CI e2e job has no PostgreSQL, so the M5 browser acceptance does not run in CI

- Where: `.github/workflows/ci.yml:65-88` (`e2e` job: no `services: postgres`, no `KILO_TEST_DATABASE_URL` or `KILO_TEST_ADMIN_DATABASE_URL`). `apps/desktop/e2e/m5-acceptance.spec.ts:353` (`test.skip(!ADMIN_URL, ...)`) and `:283` (`if (dbs)`).
- Reproduction: read the job. In CI, `ADMIN_URL` is undefined. Test C (guided install against a real server, trial dataset, one sale) is skipped. Test B does no backup or restore: it re-pulls from the same in-memory server (`let target = server`). The run is still green.
- Expected: K-PLT-063 says "CI picks up the new tests", and K-PLT-061b's criteria are the release proof for AC5 and the installer. CI should run them on every push, as `checks` does for the server integration tests.
- Actual: on CI, only test A and a reduced test B run. Before the first release, a regression in the real installer flow, in the backup and restore round trip through the browser, or in the trial load would ship green. The K-PLT-063 brief came before K-PLT-061b, so this is a gap left by the order of the tasks, not a deviation by an agent.

### F2 [MINOR] The failure path of `verifyAppendOnly` is untested

- Where: `apps/server/src/setup.ts:350-364`. Tests in `setup.integration.test.ts:105-115`.
- Reproduction (scratch mutation, reverted): replace `if (code !== '42501') throw err;` with `void err;`. The verifier then passes for any account, even one that can UPDATE `events`. `setup.integration.test.ts` still passes (4/4).
- Expected: one test gives the app role an extra privilege (for example `GRANT UPDATE ON events`) or uses the superuser as the app account, then asserts that apply fails at `verifyAppendOnly`.
- Actual: only the positive path is covered. The table triggers still protect the data, so this is a test gap, not a hole.

### F3 [MINOR] Recommended mode resets the password of any existing role it is given, including the administrator or a superuser

- Where: `apps/server/src/setup.ts:119-132` (`names`) and `:454-469` (`ALTER ROLE %I LOGIN PASSWORD %L` when the role exists).
- Reproduction (probe, with the setup token): `POST /setup/plan {"mode":"recommended","adminUrl":"…","ownerRole":"postgres","appRole":"kilo_setup_admin"}` is accepted with an `ok` item. Apply would set generated passwords on both roles before `verifyAppendOnly` fails on the superuser app role. The precheck only reports `ownerRoleExists`/`appRoleExists` as `warn`.
- Expected: refuse role names that are the connecting administrator or a role with `rolsuper` or `rolcreaterole`. At minimum, the warning hint should say the password of the existing role will be replaced.
- Actual: the UI never sends custom names in recommended mode, so only API callers holding the token can reach this. It can still lock an operator out of their own PostgreSQL administrator account. Re-running on a PostgreSQL where another Kilo server already uses `kilo_app` also resets its password. This is expected for a resume, but the message does not say so.

### F4 [MINOR] Restore grants only to the literal `kilo_app`, unlike the installer

- Where: `apps/server/src/restore.ts:117,136-139,195-200`. Compare `setup.ts:376-396` (`replayAppGrants`).
- Reproduction: install in custom mode with an app account other than `kilo_app`, back up, then restore into a fresh database. Without `kilo_app` the restore stops with exit 5. With `--without-app-role` it restores, but the configured app account gets no grants and the server cannot use the database.
- Expected: restore takes the app role from the configured `databaseUrl` username and replays the migration grants for it, as the installer does, or the runbook says how.
- Actual: only the recommended install has a working restore path. Pilots use the recommended install, so this is MINOR.

### F5 [MINOR] Trial users have PINs published in the repository, and the PINs are not documented

- Where: `analytics/fixtures/pilot_bulk.json` `users` (manager « Alex Gérant », PIN 482913, plus two cashiers), the greengrocer dataset likewise. `packages/db/src/kilo/pilot-seed.ts:318-333` creates them in the store. `docs/pilot/runbook.md` §9 and `docs/plans/post-mvp-checklist.md` M5-4 do not mention them.
- Expected: the M5-4 checklist entry (and the runbook) say the trial dataset adds a manager and two cashiers with the published PINs, and where the trainer finds them.
- Actual: after a load, the trial store has a manager account whose PIN is public, and the operator is not told it exists or what it is. The store is flagged « magasin d'essai » and the runbook forbids loading a real store, so the impact is limited.

### F6 [MINOR] The store clock override during a trial load is app-wide and nothing blocks the app meanwhile

- Where: `apps/desktop/src/app/services.tsx:424-435` (`storeClock`) and `TrialDatasetPanel.tsx:67-89`.
- Reproduction (by reading the code): during the load, which took about 2.8 min in e2e C, the confirmation dialog is closed and the shell stays navigable. Any command on the same `kilo` instance gets the dataset time: a sale at the till, an error reported to the JET through `reportError`, a setting change.
- Expected: block the shell (a modal progress dialog) for the whole load, or apply the override only to the loader's commands.
- Actual: an operator action during the load is stamped weeks in the past and mixed into the trial history. No invariant breaks, because the trial store is fictitious and append-only.

### F7 [MINOR] Stale paragraph in runbook §9

- Where: `docs/pilot/runbook.md:247-248`: « La fonction est livrée avec la tâche K-PLT-060 ; la description ci-dessous vient du plan … Confirmer les libellés et les conditions sur le poste. »
- Expected: K-PLT-060 is merged. Replace the paragraph with the actual labels (« Charger un jeu d'essai », « Épicerie de vrac » / « Primeur », the badge) and mention F5.

### F8 [NIT] Checklist wording and order

- Where: `docs/plans/post-mvp-checklist.md`. The M5-3 placeholder says « Plain `pg_dump`-style dump », but the format is Kilo JSON lines and needs no `pg_dump`. The M5-5 row comes after M5-7.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-067 | build-agent | sonnet | F1 | Add a `postgres` service to the `e2e` job, like `checks`, with `KILO_TEST_DATABASE_URL` and `KILO_TEST_ADMIN_DATABASE_URL`, and make sure `psql` is on the runner. Update `docs/harness/CI.md`. Acceptance: in the CI log of the push, `m5-acceptance.spec.ts` C shows `✓` (not skipped) and B shows the backup and restore lines (`WARNING: --without-app-role`). Locally, `pnpm exec prettier --check .` stays clean. |
| K-PLT-068 | backend-builder | sonnet | F2, F3, F4 | `pnpm --filter @kilo/server test` with both test URLs. (a) A new integration test: an app role with `UPDATE` on `events` (or the superuser as the app account) makes apply fail at `verifyAppendOnly`, and the same `void err` mutation now fails it. (b) `/setup/plan` and `/setup/apply` refuse role names equal to the connecting administrator or to an existing `rolsuper`/`rolcreaterole` role (unit test). The `*.warn` hint for an existing role says its password will be replaced, with an i18n key listed for the UI. (c) Restore replays the migration grants for the app role named in the configured `databaseUrl` when it is not `kilo_app` (integration test). |
| K-PLT-069 | frontend-builder | sonnet | F6 | `pnpm --filter @kilo/desktop test` incl. `pilotDataset.test.tsx`. While the load runs, a blocking progress dialog (design-system `Dialog` or a component request) covers the shell. A test shows the shell cannot be reached until the load ends, and that the clock is restored on both success and failure. |
| K-PLT-070 | build-agent | haiku | F5, F7, F8 | Docs only: runbook §9 rewritten with the real labels and the trial accounts (names, roles, PINs, where to find them). Checklist M5-4 mentions the trial accounts, M5-3 says « Kilo JSON lines » and the rows are in order. `pnpm exec prettier --check .` clean. Ownership: `docs/pilot/` is build-agent's (plan). The checklist edit is the orchestrator's (`docs/plans/`), so the orchestrator can do it directly. |

Only K-PLT-067 is needed for APPROVE. K-PLT-068 to K-PLT-070 are recommended before the first release, but none of them blocks.

## Boundaries

Each task's commits stay inside the paths its brief owns. These exceptions were granted in the briefs: K-PLT-063 ran prettier on `packages/core/src/events/payload.ts` (formatting only, verified). K-PLT-065 and K-PLT-066 edited `docs/pilot/` and `docs/modules/platform.md`. K-PLT-066 edited `apps/desktop/e2e/server.ts`, only to remove the CORS shim (verified). I found no reach across modules: the desktop uses `@kilo/core` setup types and `@kilo/db` `loadPilotDataset` through package exports.

## Probes run

- Server in setup mode (`node apps/server/dist/main.js`, `KILO_CONFIG` in scratch, port 3911): the banner prints the token. `GET /setup/status` without a token returns `{configured:false, version:"0.5.0"}`. `POST /setup/plan` without a token returns 401. A preflight from `https://evil.example` gets no CORS headers. A preflight from `tauri://localhost` gets 204 with the full set of headers. `ownerRole:"a;drop"` is refused with 400. `ownerRole:"postgres"` is accepted (F3).
- Recommended install with custom names (`rvprobe_db`, `rvprobe_owner`, `rvprobe_app`) against local PostgreSQL. All steps were done. 4 grants were replayed: `rvprobe_app` has exactly SELECT and INSERT on events, server_keys and the archive tables, and SELECT, INSERT and UPDATE on pairing_codes and device_tokens. `kilo-server.json` was written with mode `-rw-------`. After that, `/setup/plan` returns 403.
- `backup` with only `KILO_CONFIG`: exit 0, file mode 0600. The same name again: EEXIST, exit 1. `restore` into the configured database: exit 5 (no `kilo_app`). With `--without-app-role`: exit 4 (not empty, nothing written). Into a fresh database: exit 0. Again: exit 4. A file with one edited store id: « checksum mismatch », exit 1.
- Mutation in `restore.ts` (emptiness guard off): `backup.integration.test.ts` "refuses a non-empty database without writing" fails. Good.
- Mutation in `setup.ts` (`verifyAppendOnly` swallows errors): every test still passes (F2).
- Analytics generator run on a clean copy: fixtures byte-identical.
- I dropped the probe databases and roles afterwards. I reverted the mutations, and `git status` in the worktree is clean.

## Open questions for the human

- None blocking. The fiscal and security questions are deferred by the 2026-12-16 rule and are flagged in the UI as stated.
