# Review: m6-release, round 1

- Reviewer: reviewer (opus)
- Branch: kilo/m6-release (origin) against origin/claude/vibrant-rubin-wv6b4n
- Commit reviewed: 09f57c6 (diff `origin/claude/vibrant-rubin-wv6b4n...09f57c6`, 57 files; tasks K-DSY-017, K-PLT-072 to K-PLT-076)
- Date: 2026-12-16

## Verdict

CHANGES_REQUESTED

Locally the code is sound. Every suite is green when I rerun it. The packaged server runs outside the repository from both the `.tar.gz` and the `.zip`, and it applies migrations to a fresh database. Each R2 finding (F1 to F4) is closed. The release workflow's artifact layout, `pick` globs, permissions, `workflow_call` wiring and version check all hold up when I trace them by hand.

One BLOCKER remains. The new `push: tags-ignore` filter in `ci.yml` stops CI from running on every branch push. No CI run exists for any commit pushed since K-PLT-074 was merged, so none of M6 has run in CI. After the merge, `main` would get no CI and no builds, and the plan's « main CI green » gate before the tag cannot be met. There is also one MAJOR: a stated test criterion of K-PLT-075 is missing.

## Verification run by the reviewer

Worktree on 09f57c6. PostgreSQL 16 was already running on localhost:5432. Env: `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`. Before e2e, no `vite preview` or server process was running, and the only `kilo*` database and roles were `kilo_test` and `kilo_setup_admin`. Afterwards the same was true.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | lockfile unchanged by the diff (no new dependency) |
| `pnpm lint` / `pnpm typecheck` / `pnpm exec prettier --check .` | pass | |
| `pnpm --filter @kilo/core test` | pass | 646 |
| `pnpm --filter @kilo/design-system test` | pass | 383 |
| `pnpm --filter @kilo/db test` | pass | 457 passed, 1 skipped |
| `pnpm --filter @kilo/server test` (both PG URLs) | pass | 335, including `package.test.ts` (it builds and boots the package) |
| `pnpm --filter @kilo/desktop test` | pass | 336 |
| `node --test scripts/*.test.mjs` | pass | 5 |
| `node scripts/check-workflows.mjs` | pass | 3 files (shape check only; it does not catch F1) |
| `node scripts/release-notes.mjs 0.6.0` | exit 0 | prints the 0.6.0 section, including « Décisions provisoires » M6-1, M6-2 and F1 to F16 |
| `node scripts/version.mjs` | `0.6.0` | |
| `uv run pytest` (analytics) | pass | 166 |
| `pnpm build` | pass | |
| `pnpm e2e --trace off` (CI=1, PW_CHROMIUM_PATH, both PG URLs) | pass | 29 passed in 3.8 min. A ✓, B ✓, C ✓ (2.6 min). Ticket validation 133 to 172 ms. Receiving: 20 parcels in 5.5 s |
| `pnpm --filter @kilo/server package -- --out <scratch>` | pass | 6.8 s, 17 MB, flat `node_modules` with no symlinks; `package.json` version 0.6.0 |
| Archive round-trip: `tar -czf` and `zip -qr` as in `build-server`, extracted to separate dirs, `node scripts/smoke-server.mjs <dir> v0.6.0` | pass | « smoke ok: version 0.6.0 » for both. The setup token is not in the output (stdout ignored). |
| Packaged CLIs outside the repo | ok | `verify-archive`, `restore` and `backup` without a configuration exit 2 with usage. `pair` prints usage. |
| Packaged server on a fresh DB (throwaway `kilo_rv_probe`, dropped afterwards) | ok | « migrations applied: 5 »; `/setup/status` → `{"configured":true,"version":"0.6.0"}` |
| GitHub Actions runs for 5d6d150, 7d79d3b, a2c74a5, 09f57c6 | **0 runs each** | `gh api repos/R4ph3rd/kilo/actions/runs?head_sha=<sha>` → `total_count: 0`. Last CI run on the branch: c268dbc (20:35, before the K-PLT-074 merge). See F1. |

## Round 2 (M5) findings

| Finding | Status | Evidence |
| --- | --- | --- |
| R2-F1 MINOR, runbook described the dialog's buttons wrongly | closed | Runbook §9 now says « aucun bouton », progress bar, « Chargement en cours : préparation du magasin… » then « … X sur Y. Ne fermez pas l'application. », matching `trial.progress.setup` and `trial.progress` in `fr.ts`. The dialog renders no buttons (test asserts 0). |
| R2-F2 MINOR, restore fell back to `kilo_app` silently | closed | `restore.ts:208-219`: exits 2 with a usage message naming the user and `--app-role`, before reading the file or connecting. Mutation (guard disabled): the new test fails. |
| R2-F3 NIT, `inert` only on initial body children, global keys not gated | closed (NIT N1 remains) | `MutationObserver` marks added body children inert and a capture `keydown` handler on `window` stops propagation outside the dialog. Mutations (no observer; no key handler): the trial test fails each time. |
| R2-F4 NIT, `roleRefusals` failed open | closed | `setup.ts:216-218` returns `role inspection failed: <message>`, so plan and apply answer 400. Mutation (back to `return []`): 1 unit and 1 integration test fail. |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-DSY-017 | `blocking` Dialog: no buttons, Escape, Tab and scrim inert, focus on dialog, `aria-busy`; API unchanged | yes | `Dialog.tsx`. The blocking test fails when the blocking key branch is removed. Existing Dialog tests unchanged and green. |
| K-DSY-017 | `ProgressBar` determinate and indeterminate, accessible, tokens, reduced motion | yes | `ProgressBar.tsx`, `kilo.css:260-267` (tokens only; dynamic width is the one inline style, inside the DS). Leaf on line contrast is about 4.9:1 in light and about 6:1 in dark. |
| K-DSY-017 | `copy` icon, stories, INDEX | yes | INDEX rows for `Icon` (46), `ProgressBar`, `Dialog.blocking` |
| K-PLT-072 | package layout, version outside repo, migrations relative to `dist/`, CLIs, test | yes | probes above; `version.ts` prefers `../package.json` named `kilo-server` (inside the repo it reads `@kilo/server`, so it falls back to the root as before) |
| K-PLT-073 | F2, F4 with tests | yes | above |
| K-PLT-074 | `workflow_call`, ECR mirror, tag check, build-server, smoke on ubuntu and windows, publish with seven assets plus `SHA256SUMS`, notes, draft dry run | **no, see F1** | The release path is traced below; it is correct. The criterion « without changing its behaviour on push » fails: CI no longer runs on branch pushes. |
| K-PLT-075 | À propos: version, channel, build, M6-1/M6-2 notice, notes address with copy | yes | `AboutPanel.tsx`, tests. « Visible to every role » was narrowed to the manager (Réglages gate) by the orchestrator in the build notes, so this is an accepted deviation. |
| K-PLT-075 | blocking dialog with `ProgressBar` (determinate from `onProgress`), late nodes inert, global keys stopped | behaviour yes, **test incomplete (F2)** | The determinate mapping is untested |
| K-PLT-075 | copy buttons use `icon="copy"` | yes | `SecretField.tsx`, `AboutPanel.tsx` are the only clipboard users |
| K-PLT-076 | CHANGELOG 0.1.0 to 0.6.0, version 0.6.0 everywhere, install « Télécharger », runbook §9 | yes | `git grep 0\.5\.0` with the brief's exclusions returns nothing. Root, db, `KILO_SOFTWARE_VERSION` and `tauri.conf.json` are 0.6.0. Asset names in install.md match `release.yml` exactly. |

## Release workflow trace (first `v0.6.0` tag)

What I checked, short of running it:

- Trigger: `release.yml` `on.push.tags: v*` fires on the human's tag push (not a `GITHUB_TOKEN` push, so it is not suppressed). `ci.yml` ignores `v*` tags as intended, but see F1 for the side effect.
- `meta`: `node scripts/version.mjs` gives 0.6.0 and `REF_NAME` is `v0.6.0`, so the check passes. The values come in through `env`, not inline `${{ }}` in the script (no injection).
- `ci`: `uses: ./.github/workflows/ci.yml` with `force_builds: true`. Inputs are declared with `type: boolean` and `inputs.force_builds` is null on plain push, so it is falsy. No secrets are used in `ci.yml`, so the missing `secrets: inherit` does not matter. The called workflow keeps `contents: read`. Concurrency: `github.workflow` is the caller's (« Release »), so the group `ci-Release-push-refs/tags/v0.6.0` cannot collide with the caller's `release-refs/tags/v0.6.0`.
- Artifacts: `kilo-web` (directory upload, so `index.html` is at the root), `kilo-windows` (two globs, least common ancestor `bundle/`, giving `msi/Kilo_0.6.0_x64_en-US.msi` and `nsis/Kilo_0.6.0_x64-setup.exe`; `bundle.targets` is `["msi","nsis"]`, `find` is recursive), `kilo-android` (`app-debug.apk`), `kilo-ios` (`Kilo-simulator.app.zip`), `kilo-server` (`.tar.gz` and `.zip`). Each `pick` pattern matches exactly one file. `'*.zip'` in `kilo-server` does not match the `.tar.gz`. The `playwright-report` artifact exists only when a job fails, and then `publish` does not run.
- `publish`: job-level `contents: write` only. `sha256sum kilo-*` writes bare file names, so `sha256sum -c` works from the download folder. That makes 7 assets plus `SHA256SUMS`. `gh release create "$TAG" … --verify-tag` runs inside a checkout with `GH_TOKEN`. Dispatch creates a `--draft` with `--target $GITHUB_SHA`.
- Token hygiene: `smoke-server.mjs` and `package.test.ts` discard the server's stdout, where the one-time setup token is printed, and stderr carries only the setup-mode warning. No secret is referenced anywhere in either workflow.
- Not verifiable before a run: the ECR image pull (`public.ecr.aws/docker/library/postgres:17`) has never run in CI because of F1.

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | No business write path changed. The restore change only adds an earlier refusal. e2e B (restore, clean audit) is green. |
| 2 | Sale never waits on the network | ok | e2e A (ten tickets with the network cut, sent exactly once) is green. The trial blocker affects Réglages only. |
| 3 | Frozen price snapshots | ok | unchanged; the clock-after-load tests still pass |
| 4 | Scale weight unmodified | ok | unchanged; e2e POS weighing is green |
| 5 | Rounding up, margin at or above target | ok | unchanged; core 646 |
| 6 | FEFO, bulk bin lot | ok | unchanged; db 457 |
| 7 | No grid reorder during open ticket | ok | unchanged |
| 8 | No out-of-stock in top slot | ok | unchanged |
| 9 | Lot and DLC/DDM for packaged receiving | ok | unchanged; e2e receiving is green |
| 10 | No deletion path, no customer data | ok, see F4 | No app path deletes data. The build script `package.mjs` deletes its own output folder, which can hold a live `kilo-server.json` (F4). |

## Design system

I grepped the added lines under `apps/desktop/src/` and `packages/design-system/src/`. There are no hex or rgb colours and no px literals. No inline style appears in app code (one dynamic `width` sits inside `ProgressBar`, in the DS). There are no raw `button` or `input` elements. The trial dialog uses `Dialog blocking`, `ProgressBar` and `Stack`. `<small className="caption">` is an existing pattern. Strings go through i18n keys (`about.*`, `trial.progress.label`), and the obsolete `trial.progress.wait` key is gone. The new DS pieces are indexed. One local markup, a raw `<dl>`, is reported as F5 (MINOR: no indexed component exists for it, and no hardcoded values are used).

## Findings

### F1 [BLOCKER] CI no longer runs on any branch push

- Where: `.github/workflows/ci.yml:4-7`
  ```yaml
  push:
    tags-ignore:
      - 'v*'
  ```
- Reproduction: `for s in 5d6d150 7d79d3b a2c74a5 09f57c6; do gh api "repos/R4ph3rd/kilo/actions/runs?head_sha=$(git rev-parse $s)" --jq .total_count; done` prints `0` four times. All four commits are on `origin/kilo/m6-release`. The last CI run on the branch is for c268dbc, pushed before K-PLT-074 was merged; every earlier push got a run. GitHub's filter rule: « If you define only tags/tags-ignore or only branches/branches-ignore, the workflow won't run for events affecting the undefined Git ref. » With only `tags-ignore`, branch pushes never match.
- Expected: CI runs on every branch push as before (brief K-PLT-074 AC1: « without changing its behaviour on push »), and tag pushes are left to `release.yml`.
- Actual: no CI on branch pushes. Consequences: (a) none of M6 has run in CI, including the ECR mirror that was meant to fix the red main run 49897049103, the `scripts` tests and `package.test.ts` on a runner; (b) after the merge, `main` gets no CI and none of the four builds; (c) the plan's release step « merge to main and main CI green » would see no run at all rather than a red one, which is easy to mistake for green. The tag itself would still start `release.yml`, so the first real CI run of this code would be the release.
- Fix: replace `tags-ignore` with `branches: ['**']`. A branch filter alone excludes all tag pushes. Update CI.md's sentence. Optionally make `check-workflows.mjs` flag a `push` filter that has only `tags`/`tags-ignore`. Then push the branch and confirm a CI run on its head SHA, with `checks` and `e2e` green on the ECR image. A `workflow_dispatch` of Release on the branch gives a full dry run (draft release) before tagging.

### F2 [MAJOR] Trial dialog: the determinate progress values are not tested

- Where: `apps/desktop/src/features/settings/TrialDatasetPanel.tsx:103` (`{...(total > 0 ? { value: Math.min(done, total), max: total } : {})}`); test `pilotDataset.test.tsx:211`.
- Reproduction: replace the spread with `{...{}}` (the bar becomes always indeterminate) and run `pnpm --filter @kilo/desktop exec vitest run src/features/settings/`: 26/26 pass.
- Expected: brief K-PLT-075 AC4 asks for « ProgressBar values ». A test asserts `aria-valuenow`/`aria-valuemax` follow `onProgress` (for example `done` of `total` while loading, and no `aria-valuenow` before the first count).
- Actual: the test only checks that a `progressbar` exists.

### F3 [MINOR] Packaged `package.json` declares `@kilo/core@0.6.0`, which exists in no registry

- Where: `apps/server/scripts/package.mjs:63-79` (`dependencies: { '@kilo/core': version, ...}`); the bundled `node_modules/@kilo/core/package.json` is `0.0.0`, `private`.
- Reproduction: build the package and read `kilo-server-0.6.0/package.json`.
- Expected: the folder must never resolve `@kilo/core` from a registry. Drop it from `dependencies` (it is bundled), or list it in `bundleDependencies` with its real version.
- Actual: a store admin who runs `npm install` or `npm ci` in the folder (a common reflex) makes npm look up `@kilo/core@0.6.0` on the public registry. It either fails or installs whatever a third party has published under that name (dependency confusion). The README does not ask for `npm install`, hence MINOR.

### F4 [MINOR] Re-running `package` deletes a live `kilo-server.json`

- Where: `apps/server/scripts/package.mjs:31` (`rmSync(target, { recursive: true, force: true })`); `config.ts:18` puts `kilo-server.json` in the package folder by default; install.md §3 says « Pour fabriquer ce dossier depuis le dépôt : `pnpm --filter @kilo/server package` (résultat dans `apps/server/release/`) ».
- Reproduction (by reading): an operator builds from the repo, starts `apps/server/release/kilo-server-0.6.0/start.sh`, runs the installer (the config with the database passwords and admin token is written inside that folder), then later re-runs `package` for the same version. The folder, including `kilo-server.json`, is removed.
- Expected: refuse (non-zero exit with a message) when the target contains `kilo-server.json` or a `*.jsonl` backup, or build into the staging dir and swap only the generated entries.
- Actual: silent loss of the store's only copy of the server secrets. The data in PostgreSQL survives, but the admin token and app passwords must be reset by hand.

### F5 [MINOR] « À propos » details are an unstyled raw `<dl>`

- Where: `apps/desktop/src/features/settings/AboutPanel.tsx:37-46`.
- Notes: `kilo.css:7` only resets `dl`/`dd` margins, so the labels (« Version », « Canal », …) and their values render as eight identical stacked lines. The DS has key-value styling (`.kl-kv`, used inside `PriceBreakdown` and `DayClose`) but no indexed component, so the app cannot use it without a component request. This is not a copy of an indexed component and uses no hardcoded value, hence MINOR rather than MAJOR.
- Expected: a component request to design-system-agent (for example `KeyValueList` built on `.kl-kv`, indexed), used by `AboutPanel`; or a `DataTable` with two columns.

### F6 [MINOR] install.md says the web zip opens in a browser

- Where: `docs/pilot/install.md:41` (« Application web, à ouvrir dans un navigateur »).
- Reproduction: `apps/desktop/dist/index.html` loads `src="/assets/index-….js"` (absolute base `/`). Opened from `file://`, the page stays blank.
- Expected: say that the zip must be served at the root of an HTTP server (any static server), or that it is for hosting, not for double-clicking.

### F7 [MINOR] Checklist M5-7 still OPEN with an outdated placeholder

- Where: `docs/plans/post-mvp-checklist.md` row M5-7 (« the server is built from the repository », OPEN).
- Expected: status updated (packaged server shipped in 0.6.0, K-PLT-072), consistent with CHANGELOG 0.6.0 « M5-7 traité » and runbook §11.

### N1 [NIT] The global key block depends on listener order

`TrialDatasetPanel.tsx:85-90`. `stopImmediatePropagation` on a `window` capture listener does not stop `window` capture listeners registered earlier (same target, same phase). `useScanner` registers exactly that way (`useScanner.ts:94`). Today no scanner consumer is mounted on Réglages (`App.tsx` renders only the active route), so nothing leaks. The test adds its listener after the blocker, so it cannot catch this. A future global shortcut or app-level scanner would bypass the block. A shared « app busy » flag read by `useScanner` would be robust.

### N2 [NIT] Package README and helper wording

- `README.txt` (from `package.mjs`) shows `verify-archive archive.json`, while the CLI's usage says `<archive.jsonl>`.
- It shows `node dist/pair.js` without the required `--store` and `KILO_ADMIN_TOKEN`.
- On a double-click, `start.cmd` closes its window when Node is missing or the server exits (no `pause`), so the error cannot be read.
- install.md: older macOS releases have no `sha256sum`; `shasum -a 256 -c SHA256SUMS` works everywhere.

### N3 [NIT] Small code notes

- `AboutPanel.test.tsx:15`: the comment « no build info injected under vitest » is wrong, since vite `define` applies to vitest. The test passes because the `build` prop is given.
- The `ProgressBar` label repeats the dialog title.
- The build date is a UTC day, not a Europe/Paris date.
- `restore --without-app-role` with a non-plain configured user is refused with advice to pass `--app-role`, although the operator asked for no grants.
- CI.md: also say to delete a dry-run draft before pushing the real tag.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-077 | build-agent | sonnet | F1, N2 (macOS line), N3 (CI.md draft line) | `ci.yml` push filter `branches: ['**']`; CI.md updated; `node scripts/check-workflows.mjs` (optionally rejecting a tags-only push filter); after the orchestrator pushes, `gh api "repos/R4ph3rd/kilo/actions/runs?head_sha=<head>"` shows a CI run with `checks` and `e2e` green on the ECR image. Recommended before tagging: a `workflow_dispatch` Release dry run producing a draft with 8 assets, then delete the draft. |
| K-PLT-078 | frontend-builder | sonnet | F2, N3 (test comment) | Trial test asserts `aria-valuenow`/`aria-valuemax` follow `onProgress` and are absent before the first count; the mutation `{...{}}` makes it fail. `pnpm --filter @kilo/desktop test` |
| K-PLT-079 | backend-builder | haiku | F3, F4, N2 (README) | `package.mjs`: no `@kilo/core` registry dependency in the output `package.json`; refuses (non-zero, message) when the target holds `kilo-server.json`; README commands match the CLIs' usage; `start.cmd` pauses on a non-zero exit. A test in `package.test.ts` for the refusal. `pnpm --filter @kilo/server test` |
| K-DSY-018 then K-PLT-080 | design-system-agent, then frontend-builder | sonnet | F5 | Indexed key-value component (stories, tests, INDEX); `AboutPanel` uses it. DS and desktop tests green. May be deferred by the orchestrator, since it is MINOR. |
| (orchestrator) | orchestrator | opus | F6, F7 | install.md web-zip line (build-agent, haiku); checklist M5-7 status. `pnpm exec prettier --check .` |

Required for APPROVE: F1 and F2. F3 to F7 and the NITs may follow, at the orchestrator's choice.

## Boundaries

Every task commit stays inside its owner's paths or a granted exception:

- K-DSY-017 (557339b): `packages/design-system/` and `docs/design-system/INDEX.md`.
- K-PLT-072 (98e02d0): `apps/server/`, `docs/modules/platform.md`, and the install.md server paragraph.
- K-PLT-073 (c1b2e12): `apps/server/` and `platform.md`.
- K-PLT-074 (12ae965): `.github/`, `scripts/`, `docs/harness/CI.md` and `.gitignore`.
- K-PLT-075 (7e4f3ef): `apps/desktop/src/`, plus `vite.config.ts` and `globals.d.ts` (granted).
- K-PLT-076 (2bb25b2): CHANGELOG, the version fields (granted), install.md and the runbook.

No new dependency: the lockfile is untouched, and `pnpm deploy` is built in.

## Probes run

- Package build into a scratch dir outside the repo, followed by tar and zip round-trips. `smoke-server.mjs` passed on both extractions, and the CLIs gave the expected exit codes.
- Packaged server against a fresh throwaway database: 5 migrations applied and `/setup/status` reported configured, version 0.6.0. The database was dropped afterwards.
- Mutations, each reverted (`git status` clean afterwards):
  - `roleRefusals` back to fail-open: 2 tests fail.
  - Restore guard disabled: 1 test fails.
  - Blocker without the `keydown` handler: the trial test fails.
  - Blocker without the `MutationObserver`: the trial test fails.
  - Dialog without the blocking key branch: the DS test fails.
  - Escape removed from the blocking branch: no test fails, which is correct because that mutation does not change behaviour (the early return already ignores Escape).
  - ProgressBar values removed: no test fails (F2).
- GitHub REST: runs per head SHA (F1); the repository is public, so the release page and assets will be reachable by stores.

## Open questions for the human

- None blocking. Fiscal and security items stay deferred under the 2026-12-16 rule. The M6-1 placeholder is shown in Réglages « À propos » (compact `ProvisionalNotice`), in the release notes and in install.md, as the checklist promises. M6-2 appears in the same places as plain text, which matches its OPEN status.
