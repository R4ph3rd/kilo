# Review: m6-release, round 2

- Reviewer: reviewer (opus)
- Branch: kilo/m6-release (origin) against origin/claude/vibrant-rubin-wv6b4n
- Commit reviewed: 5db4639 (new diff `09f57c6..5db4639`, 32 files; tasks K-PLT-077, K-PLT-078, K-PLT-079, K-DSY-018, K-PLT-080, plus the orchestrator's checklist edit for F7)
- Date: 2026-12-16

## Verdict

APPROVE

The round 1 BLOCKER (F1) and MAJOR (F2) are closed. CI now runs on branch pushes: run 49908196455 for 5db4639 finished `success`, with `checks` and `e2e` green on the ECR `postgres:17` image. On a mutation, each fix's test fails. Two MINOR findings remain, both in `docs/pilot/install.md`. The macOS checksum advice is wrong when only some files were downloaded (my own round 1 advice was wrong), and the new web-zip paragraph leaves out that a web till served from another machine needs HTTPS. Neither blocks. I recommend fixing both before the `v0.6.0` tag, because stores read this page.

## Verification run by the reviewer

Worktree on 5db4639. PostgreSQL 16 was already running on localhost:5432. Env: `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`. Before and after e2e there was no `vite`, `preview` or `dist/main.js` process, and the only `kilo*` database and roles were `kilo_test` and `kilo_setup_admin`.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | no manifest or lockfile change in the diff (no new dependency) |
| `pnpm lint` / `pnpm typecheck` / `pnpm exec prettier --check .` | pass | |
| `pnpm --filter @kilo/core test` | pass | 646 |
| `pnpm --filter @kilo/design-system test` | pass | 388 (+5 KeyValueList) |
| `pnpm --filter @kilo/db test` | pass | 457 passed, 1 skipped |
| `pnpm --filter @kilo/server test` (both PG URLs) | pass | 338 (+2 packager refusal, +1 restore) |
| `pnpm --filter @kilo/desktop test` | pass | 339 (+2 trial blocker, +1 Paris build day) |
| `node --test scripts/*.test.mjs` | pass | 10 (+5 check-workflows) |
| `node scripts/check-workflows.mjs` | pass | 3 files |
| `node scripts/version.mjs` / `node scripts/release-notes.mjs 0.6.0` | `0.6.0` / exit 0 | |
| `uv run pytest` (analytics) | pass | 166 |
| `pnpm build` | pass | |
| `pnpm e2e --trace off` (CI=1, PW_CHROMIUM_PATH, both PG URLs) | pass | 29 passed in 3.9 min. A ✓, B ✓, C ✓ (2.7 min). Add-line p95 5.9 ms (budget 300), validation after the last scan 148 ms (budget 3000), ticket validation 128 to 174 ms |
| `pnpm --filter @kilo/server package -- --out <scratch>` | pass | output `package.json` dependencies are `fastify` and `pg` only. Tar round-trip, then `scripts/smoke-server.mjs <dir> 0.6.0`: « smoke ok: version 0.6.0 on linux » |
| GitHub Actions run 49908196455 (push, 5db4639) | **success** | `checks` success, `e2e` success, the four builds skipped (non-main push, as designed). The `checks` log shows `docker pull public.ecr.aws/docker/library/postgres:17`. |

## Round 1 findings

| Finding | Status | Evidence |
| --- | --- | --- |
| F1 BLOCKER, CI did not run on branch pushes | closed | `ci.yml:4-6` is `push: branches: ['**']`. Run 49908196455 exists for 5db4639 and is green on the ECR image (above). `check-workflows.mjs` now rejects a tags-only `push` filter outside the allowlist. Mutations (scratch copy): putting `tags-ignore` back into `ci.yml` makes `check-workflows.mjs` exit 1 with the expected message and fails the « repository workflows pass » test. Disabling the check makes 2 of 5 tests fail. |
| F2 MAJOR, progress values untested | closed | `trialBlocker.test.tsx` asserts no `aria-valuenow` before the first count, then 3 of 10, then 10. Mutation `{...{}}` in `TrialDatasetPanel.tsx:106` fails « has no value before the first count, then follows onProgress ». |
| F3 MINOR, `@kilo/core` declared for a registry | closed | output `package.json` has no `@kilo/core` (probe); `node_modules/@kilo/core` is still bundled and the server boots. Mutation (re-declared): the package test fails. |
| F4 MINOR, `package` deleted a live `kilo-server.json` | closed | `package.mjs:32-49` refuses before any `rmSync`. Probe: with `kilo-server.json` planted in my scratch target, `package` exits 1 and the folder is intact. Mutation (`kept = []`): both refusal tests fail. |
| F5 MINOR, raw `<dl>` in « À propos » | closed | `KeyValueList` is indexed (INDEX.md, story, tests, export count updated). `AboutPanel.tsx` uses it, and no raw `dl`/`dt`/`dd` or `kl-kv` is left in `apps/desktop/src`. |
| F6 MINOR, web zip « à ouvrir dans un navigateur » | closed, with follow-up R2-F2 | install.md now says to serve it from the root of an HTTP server and warns against `file://`. It does not say that a till served from another machine needs HTTPS (R2-F2). |
| F7 MINOR, checklist M5-7 | closed | `post-mvp-checklist.md` M5-7 is DONE, citing K-PLT-072 and K-PLT-074 |
| N1 NIT, key block depends on listener order | closed | `app/busy.ts` holds a counted flag for the whole `LoadBlocker` lifetime. `useScanner` resets and ignores keys while it is held. The test registers the scanner before the blocker. Mutations: removing the check in `useScanner`, never holding the flag, or never releasing it each make the test fail. |
| N2 NIT, README, start.cmd, macOS checksum | README and start.cmd closed, macOS line **not** closed (R2-F1) | README commands match the CLIs' usage. I ran `pair` and `verify-archive` packaged with no arguments. `start.cmd` checks `where node` and pauses on both failure paths. |
| N3 NIT, small code notes | closed | Test comment fixed. The build date is a full instant shown as its Europe/Paris day (`AboutPanel.test.tsx` uses 23:30Z on 15/12, which shows 16/12; mutation to a UTC slice fails it). `restore --without-app-role` skips the role-name check (mutation fails the new test). CI.md has the dry-run draft line. The `ProgressBar` label repeating the title is unchanged, which is acceptable. |

## Acceptance criteria (fix tasks)

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-077 | push filter `branches: ['**']`, check rejects tags-only, CI.md updated | yes | above, run 49908196455 |
| K-PLT-077 | CI.md dry-run and delete-draft line | yes | CI.md « Release process » step 5 |
| K-PLT-077 | install.md web zip served by HTTP | yes, incomplete | R2-F2 |
| K-PLT-077 | install.md macOS `shasum -a 256 -c SHA256SUMS` | done as briefed, but the advice is wrong for partial downloads | R2-F1 (the error comes from my round 1 note) |
| K-PLT-078 | progress values tested, mutation fails | yes | above |
| K-PLT-078 | shared app-busy flag, scanner registered earlier gets nothing | yes | above |
| K-PLT-078 | test comment, Paris build day | yes | above |
| K-PLT-079 | no `@kilo/core` dependency, server starts | yes | probe and package test |
| K-PLT-079 | refusal on `kilo-server.json` or `*.jsonl`, nothing deleted, test | yes | probe and 2 tests |
| K-PLT-079 | README matches usage, `start.cmd` pause | yes | probe; package test asserts them |
| K-PLT-079 | `--without-app-role` not refused for a non-plain user, test | yes | mutation |
| K-DSY-018 | indexed `KeyValueList` on `.kl-kv`, tokens, compact density, exported | yes | `KeyValueList.tsx`; the new CSS rule uses `--space-1` only |
| K-DSY-018 | story, INDEX entry, tests (roles, a11y) | yes | 5 tests, `term`/`definition` roles. The brief also asked for a README. No maintained component has one (the per-component READMEs live only in the read-only `source/` hand-off), so this follows the package convention. |
| K-PLT-080 | AboutPanel uses `KeyValueList`, no raw dl | yes | grep |
| K-PLT-080 | build date is the full ISO instant | yes | `vite.config.ts:23` |

## Release path, re-checked

- `ci.yml` push is now `branches: ['**']`, so a `v*` tag push starts only `release.yml`. `release.yml` calls `ci.yml` through `workflow_call`, where the called workflow's `on.push` filter does not apply. The four build jobs run there because `inputs.force_builds` is true.
- `check-workflows.mjs` allowlist: `TAG_ONLY_ALLOWED = {'release.yml'}`, matched on the file's basename. `release.yml` is tag-only on purpose (`push.tags: v*` plus `workflow_dispatch`), so allowing it is correct. Every other workflow with a tags-only push filter is rejected. A future second tag-driven workflow would need its own entry, which is the intended friction.
- Version check (`meta`): unchanged. `scripts/version.mjs` reads `0.6.0`, and the tag must be `v0.6.0`. Values come through `env`.
- Publish globs: unchanged since round 1. I traced them again against the current `tauri.conf.json` targets and the `build-server` archive names. Each `pick` matches exactly one file, and `'*.zip'` in `dl/kilo-server` does not match the `.tar.gz`. My packaged output has the same top folder name `kilo-server-0.6.0` that `build-server` archives.
- Still unexercised: no Release run has happened yet (dispatch dry run or tag). The CI part now has a green run. `build-server`, `smoke-server` (Windows `Expand-Archive`) and `publish` will first run on the dry run. The plan's recommended `workflow_dispatch` dry run before tagging stays the right gate.

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | No business write path changed. The restore change only skips a name check when no grants are given. e2e B (restore, clean audit) is green. |
| 2 | Sale never waits on the network | ok | e2e A is green. The app-busy flag is held only while the trial dataset loads in Réglages; it is released in the effect cleanup on success, error or unmount. |
| 3 | Frozen price snapshots | ok | unchanged |
| 4 | Scale weight unmodified | ok | unchanged; e2e weighing green |
| 5 | Rounding up, margin at or above target | ok | unchanged; core 646 |
| 6 | FEFO, bulk bin lot | ok | unchanged; db 457 |
| 7 | No grid reorder during open ticket | ok | unchanged |
| 8 | No out-of-stock in top slot | ok | unchanged |
| 9 | Lot and DLC/DDM for packaged receiving | ok | unchanged; e2e receiving and M1 (b) green |
| 10 | No deletion path, no customer data | ok | The packager now refuses to delete a folder holding the config or backups (F4 closed). No app path deletes data. |

## Design system

I grepped the added lines under `apps/desktop/src/` and `packages/design-system/src/` for hex and rgb colours, px literals, `style=` and raw `button`, `input`, `dl`, `dt` and `dd`. The only hits are the `dl`/`dt`/`dd` inside the DS `KeyValueList` itself. The new CSS rule `.kl-kv--compact>div{padding:var(--space-1) 0}` uses a token. The `6px` padding in the base `.kl-kv` rule predates this milestone. All strings still go through i18n keys. `KeyValueList` is in INDEX.md. It adds no rule, so RULES.md needs no change.

## Findings

### R2-F1 [MINOR] macOS checksum command fails when only some files were downloaded

- Where: `docs/pilot/install.md:58-64`
- Reproduction (scratch dir): `SHA256SUMS` lists `kilo-a` and `kilo-b`, and only `kilo-a` is present. `shasum -a 256 -c SHA256SUMS` (Digest::SHA 6.04) prints `kilo-a: OK`, then `kilo-b: FAILED open or read` and a warning, and exits 1.
- Expected: the store admin downloads one or two files (for example the Windows installer) and gets a clean OK for them.
- Actual: one « FAILED » line for each of the other six assets. The next sentence of the doc (« Une ligne « FAILED » signifie que le fichier est incomplet ou modifié : le télécharger à nouveau ») then tells them to re-download. The added sentence « ne vérifier que ceux téléchargés » gives no command for that. This came from my round 1 N2, which wrongly said the command « works everywhere ».
- Fix: for macOS, give `grep ' kilo-0.6.0-windows-setup.exe$' SHA256SUMS | shasum -a 256 -c -`. I verified it: it prints `OK` and exits 0, and it works with any `shasum`. Optionally mention `shasum -a 256 -c --ignore-missing SHA256SUMS`, which works with the recent `shasum` (6.04 here) but may be missing on old macOS. Also say that « FAILED open or read » means the file is absent, not corrupt.

### R2-F2 [MINOR] Web zip: no mention that a till served from another machine needs HTTPS

- Where: `docs/pilot/install.md:67-69` (the new paragraph, which suggests `python3 -m http.server`).
- Reproduction: I served a page with `python3 -m http.server` on a non-loopback address (192.0.2.2) and loaded it in the bundled Chromium. It reports `isSecureContext=false` and `crypto.subtle` undefined. Kilo hashes every event with `globalThis.crypto.subtle.digest` (`packages/core/src/events/hash.ts:49`) and makes the device key with `crypto.subtle.generateKey` (`apps/desktop/src/app/signer.ts:56`).
- Expected: the paragraph says to open the web app either on the machine that serves it (`http://localhost:…`) or through HTTPS, and to add that origin to `KILO_ALLOWED_ORIGINS` (§ configuration, which already mentions it).
- Actual: a store that serves the folder on a NAS or PC and opens `http://<ip>:8000` from a tablet gets a till that cannot record a sale. It fails loudly, with no data loss. The Windows installer, the primary till, is not affected, hence MINOR.

### R2-N1 [NIT] Small notes

- `AboutPanel.tsx:12`: the doc comment still says « Every role », but the panel sits in Réglages, which is manager-only (an accepted deviation, see build notes).
- `AboutPanel.tsx` wraps three values in `Inline` (a flex layout primitive) only to carry `data-testid`. A `testId` per `KeyValueItem` would be cleaner.
- `KeyValueList.stories.tsx`: the story title is « Pricing and labels/KeyValueList » and the INDEX row sits in that section, but the component is general purpose (it is used by À propos).
- Commit a0be178 (K-PLT-079) carries `Co-Authored-By: Claude Haiku 5.5`, not the trailer prescribed in the brief. The attribution is accurate, but it does not follow the brief.

## Fix tasks

No fix task is required for APPROVE. Recommended before pushing the `v0.6.0` tag (docs only):

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| (orchestrator picks an ID, K-PLT-081) | build-agent | haiku | R2-F1, R2-F2 | install.md macOS line uses the `grep … \| shasum -a 256 -c -` form (optionally `--ignore-missing` noted for recent macOS) and explains « FAILED open or read »; web-zip paragraph requires `localhost` or HTTPS plus `KILO_ALLOWED_ORIGINS`. `pnpm exec prettier --check .` |
| (optional) | frontend-builder / design-system-agent | haiku | R2-N1 | comment and story title; `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/design-system test` |

Release gate, unchanged from the plan: a `workflow_dispatch` Release dry run on the branch (draft with 8 assets), delete the draft, merge to main, confirm a green main CI run with the four builds, then tag.

## Boundaries

- K-PLT-077 (d173ace): `.github/workflows/ci.yml`, `scripts/`, `docs/harness/CI.md`, `docs/pilot/install.md`, all owned per brief.
- K-PLT-078 (79c8842): `apps/desktop/src/` only.
- K-PLT-079 (a0be178): `apps/server/` and `docs/modules/platform.md`.
- K-DSY-018 (b1e5b63): `packages/design-system/` and `docs/design-system/INDEX.md`.
- K-PLT-080 (0bc8ec9): `apps/desktop/src/` and `apps/desktop/vite.config.ts` (exception granted in the brief).
- Orchestrator: `docs/plans/` (briefs, plan notes, checklist M5-7).

No new dependency, and no file outside these paths.

## Probes run

- Mutations, each reverted (`git status` clean afterwards):
  - `ci.yml` filter back to `tags-ignore` (scratch copy): the check exits 1.
  - Push-filter check disabled: 2 tests fail.
  - Progress spread `{...{}}`: 1 test fails.
  - `isAppBusy` check removed from `useScanner`: 1 test fails.
  - Flag never held: 1 test fails.
  - Flag never released: 1 test fails.
  - Build day as a UTC slice: 1 test fails.
  - Packager refusal disabled: 2 tests fail.
  - `@kilo/core` re-declared: 1 test fails.
  - `!withoutAppRole` guard removed: 1 test fails.
- Package build into a scratch dir: output `package.json`, README section 4, `start.cmd` (CRLF, two `pause`), tar round-trip and smoke OK. Packaged `pair` and `verify-archive` print usage matching the README. With a planted `kilo-server.json`, a second `package` run exits 1 and leaves the folder intact.
- `shasum` behaviour with a partial download (R2-F1), and the `grep | shasum -c -` alternative.
- Chromium secure-context check over plain HTTP on a non-loopback address (R2-F2).
- GitHub REST: the jobs and steps of run 49908196455, and the `checks` log for the ECR pull.

## Open questions for the human

- None blocking. Fiscal and security items stay deferred under the 2026-12-16 rule.
