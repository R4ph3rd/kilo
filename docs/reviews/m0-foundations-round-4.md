# Review: m0-foundations, round 4

- Reviewer: reviewer (opus)
- Branch: `claude/vibrant-rubin-wv6b4n` at 5fdfa8f (merge of `kilo/m0-foundations` at 8df0646; `git diff 8df0646 5fdfa8f` is empty). Focused re-review of 3443975..5fdfa8f (K-PLT-014a, K-PLT-014b, K-PLT-014c, and the orchestrator's STATUS entry).
- Commit reviewed: 5fdfa8f
- Date: 2026-12-15

## Verdict

APPROVE

The round-3 BLOCKER (F1, `build-android`) is closed. In workflow_dispatch run 49509322810 on 5fdfa8f, all six jobs succeed, and the job log shows `./gradlew assembleDebug` running to `BUILD SUCCESSFUL` and uploading one APK. The diff is small, stays inside the owners' paths and is CI-safe. Local checks are still green. Only MINOR and NIT findings remain.

## Verification run by the reviewer

Local commands ran in a detached worktree at 5fdfa8f (`/tmp/claude-0/s/018977975287/scratchpad/wt-r4`), which I removed afterwards.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | exit 0 |
| `pnpm exec prettier --check .` | pass | exit 0 |
| `pnpm lint` | pass | exit 0 |
| `pnpm typecheck` | pass | exit 0 |
| `pnpm test` | pass | core 13, db 35, design-system 221 (55 files), desktop 11, server 1 |
| `pnpm build` | pass | exit 0 |
| `pnpm --filter @kilo/desktop build:web:full` | pass | `dist/storybook/index.html` present |
| `pnpm e2e --trace off` | pass | 4/4 |
| `cd analytics && uv run pytest` | pass | 15 passed |
| YAML parse of both workflows (PyYAML) | pass | ci.yml has triggers push, pull_request and workflow_dispatch, `permissions: contents: read`, and 6 jobs. The probe has workflow_dispatch only and no `permissions` key. |
| `actionlint` | not run | not installed here. GitHub parsed and ran both workflows. |
| CI run 49509322810 (workflow_dispatch, 5fdfa8f, ci.yml) | success | `gh api repos/R4ph3rd/kilo/actions/runs/49509322810`, run_attempt 1. Jobs checks, e2e, build-web, build-windows, build-ios and build-android all succeeded. |
| CI run 49509305390 (push, 5fdfa8f) | success | |
| Probe run 49509117909 (workflow_dispatch, 5f76cef, android-sdk-probe.yml) | success | all steps succeeded |
| Runs 49509115297 and 49509120977 (5f76cef) | cancelled | Superseded by the 5fdfa8f push and dispatch through the per-event concurrency group. Expected. |

### F1 evidence (gh api REST only)

- Job 152420893733 `build-android`: every step succeeded, in this order: setup-java, "Install Android SDK packages", `pnpm install`, `build:web`, "Generate and sync Android project", "Assemble debug APK", upload-artifact.
- Job log (`/actions/jobs/152420893733/logs`, 501 lines):
  - SDK step: `sdkmanager --version` prints `20.0`, which is the runner's own cmdline-tools and not setup-android's 16.0. The install of `platform-tools platforms;android-37.0 build-tools;37.0.0` ends at "100% Computing updates..." with exit 0. The packages were already on the runner image, so nothing was downloaded.
  - `cap add android` and `cap sync android` succeed.
  - `##[group]Run ./gradlew assembleDebug` is followed by `> Task :app:compileDebugJavaWithJavac`, `> Task :app:packageDebug`, `> Task :app:assembleDebug` and `BUILD SUCCESSFUL in 1m 31s`, with "62 actionable tasks: 62 executed".
  - upload-artifact: `path: apps/desktop/android/app/build/outputs/apk/debug/*.apk` gives "With the provided path, there will be 1 file uploaded", then "Artifact kilo-android has been successfully uploaded! Final size is 4514349 bytes. Artifact ID is 16864900479".
- Artifacts endpoint: `kilo-android` is 4 514 349 bytes, not expired, sha256 `b227fe0f…5ce65`, which matches the digest in the log. `kilo-ios` is 1 648 733 bytes, `kilo-windows` 4 696 751 and `kilo-web` 2 400 685.
- About `app-debug.apk` by name: the artifact zip is served from `productionresultssa31.blob.core.windows.net`, which the review sandbox's proxy blocks with a 403. I could not open the zip, and GitHub's REST API has no endpoint that lists the files inside an artifact. The evidence is therefore indirect but consistent. Exactly one `*.apk` was found in `app/build/outputs/apk/debug/` after `:app:packageDebug`. AGP names that output `app-debug.apk` for module `app` and variant `debug`. The size of 4.5 MB fits a Capacitor debug APK. A human can confirm in a few seconds by downloading the artifact from the run page.

## Round-3 findings: status

| Round-3 finding | Fix task | Status | Evidence |
| --- | --- | --- | --- |
| F1 [BLOCKER] `build-android` fails in SDK setup | K-PLT-014a/b/c | **closed** | See above. The task was decomposed into diagnosis (a) and fix (b, c), as the model policy requires after a second failure. |
| F2 [MINOR] `importRemote` full scan and envelope-only validation | none (sync milestone) | carried | `packages/db` is unchanged in this range |
| F3 [MINOR] DayClose cash gap computed from raw micros | none | carried | `packages/design-system` is unchanged |
| F4 [MINOR] PaymentPanel over-long `defaultReceived` shown but parsed as 0 | none | carried | unchanged |
| F5 [MINOR] No agent reports in the repo | orchestrator | carried, and it now applies to K-PLT-014 too | `docs/plans/m0-foundations/` has no brief or report for K-PLT-014a/b/c. Only STATUS.md mentions them. |
| F6 [NIT] Dead `isCentAligned`, non-rehashed echo test, « Remise −0,00 € » | none | carried | unchanged |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-014a | A diagnostic run lists the runner's installed and available platforms and build-tools before a package path is chosen | yes | Probe run 49509117909: `ANDROID_HOME=/usr/local/lib/android/sdk`, sdkmanager 20.0, installed `platforms/android-37.0`, `37.1`, `37.2` and betas, and `build-tools;37.0.0`. `sdkmanager --list` names `platforms;android-37.0`. |
| K-PLT-014b | build-android installs the SDK with the runner's sdkmanager, not setup-android@v3 | yes | ci.yml:125-130 and the log line `20.0` |
| K-PLT-014c | Platform package path matches the runner's naming | yes | ci.yml:108 `platforms;android-37.0` matches the probe output |
| K-PLT-014 (round-3 acceptance) | One dispatch run with build-android green, `kilo-android` containing the APK, and web, windows and ios still green | yes. The APK file name is inferred, not inspected (see above). | Run 49509322810 |
| K-PLT-014 | Local lint, typecheck and tests unaffected | yes | table above |
| K-PLT-014 | CI.md reflects the new mechanism | yes | CI.md:16 describes the runner sdkmanager, the env variables and the probe |

## Invariants

This range only changes CI and docs. No product code, schema, rule or UI changed (`git diff --stat 3443975..5fdfa8f` touches `.github/workflows/*` and `docs/harness/*` only).

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok, unchanged | `packages/db` untouched. db tests 35/35. |
| 2 | Sale never waits on the network | not applicable | no sale path |
| 3 | Frozen price snapshots | not applicable | |
| 4 | Scale weight unmodified | ok, unchanged | DS untouched. 221/221. |
| 5 | Rounding up, margin at or above target | ok (reference), unchanged | core 13/13, pytest 15/15 |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | |
| 8 | No out-of-stock product in a top slot | ok (reference), unchanged | |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | no storage code changed |

Design system: `apps/desktop/src` and `packages/design-system` are unchanged in this range, so no grep was needed beyond round 3.

Boundaries: 09552ec, feee520 and 8df0646 (build-agent, K-PLT-014a/b/c) touch only `.github/workflows/` and `docs/harness/CI.md`. b58b8c2 (orchestrator) touches only `docs/harness/STATUS.md`. `docs/harness/CI.md` sits outside build-agent's listed paths, but it is the CI doc for `.github/` and earlier rounds accepted build-agent edits to it. I flag it here for consistency only, not as a violation.

Dependencies: no new package dependency. The diff removes one third-party action (`android-actions/setup-android@v3`) and adds none.

## Findings

### F7 [MINOR] Probe workflow has no `permissions` block

- Where: `.github/workflows/android-sdk-probe.yml` (top level)
- Reproduction: YAML parse shows `permissions: None`. ci.yml sets `permissions: contents: read`.
- Expected: least privilege. The probe needs no token scope at all, so it should declare `permissions: {}`.
- Actual: the job gets the repository's default `GITHUB_TOKEN` scopes. The risk is low. The workflow triggers only on `workflow_dispatch`, so only users with write access can run it. It does no checkout, uses no secrets and no third-party actions, and runs only `echo`, `ls` and `sdkmanager --version/--list`, all with `continue-on-error`. It cannot block or affect `ci.yml`.

### F8 [NIT] Android artifact upload uses `if-no-files-found: warn`

- Where: `.github/workflows/ci.yml:144-145` (this predates the range)
- Expected: `error`, so a green job always carries an APK.
- Actual: if Gradle ever changes the output path, the job would go green with an empty artifact. Today `bash -e` plus `assembleDebug` already make a failed build red, so this only guards against a path drift.

### F9 [NIT] License acceptance failure is silenced

- Where: `.github/workflows/ci.yml:129` (`yes | "$SDKMANAGER" --licenses > /dev/null || true`)
- Actual: a licensing failure would be hidden here. It would still surface in the next install line or in Gradle, so the cost is only a less direct error message. The log line "yes: standard output: Broken pipe" is harmless.

### Should the probe workflow stay?

It is harmless, as F7 explains. It is also useful. CI.md:16 now points to it as the way to re-derive `ANDROID_PLATFORM` and `ANDROID_BUILD_TOOLS` when the runner image changes, and the runner already ships `android-37.1` and `android-37.2`. Keep it, add `permissions: {}`, and consider adding it to the job table in CI.md so it is not mistaken for dead config. Removing it would also be acceptable, but then the CI.md reference has to go too.

## Fix tasks (when CHANGES_REQUESTED)

None required. Optional, at the next build-agent touch of CI: add `permissions: {}` to the probe (F7) and switch `if-no-files-found` to `error` for the android and ios uploads (F8). Acceptance check: a workflow_dispatch run stays green. Carried F2-F6 keep their earlier routing (F2 to the sync milestone, F3, F4 and F6 to design-system-agent, F5 to the orchestrator).

## Probes run

- Probe log review (run 49509117909): the runner image has preinstalled `platforms/android-37.0`, `37.1`, `37.2` and `37.2-beta1..3`, and build-tools up to `37.0.0`. The chosen packages are therefore present on the image, and the install step is a no-op that does not depend on dl.google.com availability.
- Cross-check of package name and template: round 3 extracted the Capacitor 9.2.0 template (`compileSdkVersion = 37`). Gradle resolved it against `android-37.0` without error (`:app:compileDebugJavaWithJavac` ran).
- Workflow parse of ci.yml and the probe with PyYAML: triggers, permissions and job lists are as described above.
- Artifact download attempted through `gh api .../artifacts/16864900479/zip`. The redirect to the Azure blob host was refused by the sandbox proxy (403), so the APK contents were not inspected (see F1 evidence).

## Open questions for the human

- Please confirm, by downloading `kilo-android` from run 49509322810, that it contains `app-debug.apk`. The reviewer could not fetch the blob from the sandbox.
- Still open from earlier rounds: the floor-price reading, the arrival score shape, chain-head anchoring (fiscal), DS money props as integer micro-euros, `hatchling` as the analytics build backend, and the Capacitor pin policy (SDK 37 works today, so no change is needed for M0).
