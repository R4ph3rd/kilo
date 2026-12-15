# Review: m0-foundations, round 3

- Reviewer: reviewer (opus)
- Branch: `claude/vibrant-rubin-wv6b4n` at bce08c1, against d3a3349. Round 2 reviewed 96585d1; this round focuses on 96585d1..bce08c1 (K-PLT-011, K-PLT-012, K-DSY-003 and orchestrator docs).
- Commit reviewed: bce08c1
- Date: 2026-12-15

## Verdict

CHANGES_REQUESTED

K-PLT-012 and K-DSY-003 hold up: all local commands passed when I reran them, the probes give the expected results, and the new tests catch mutations. The round-2 BLOCKER is still open. `build-android` fails again in the workflow_dispatch run, this time on `platforms;android-37` (F1). Windows, web and iOS are green.

## Verification run by the reviewer

Everything ran in a separate worktree at bce08c1 after `pnpm install --frozen-lockfile`.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm exec prettier --check .` | pass | exit 0 |
| `pnpm lint` | pass | exit 0 |
| `pnpm typecheck` | pass | exit 0 |
| `pnpm test` | pass | core 13, db 35, design-system 221 (55 files), desktop 11, server 1 |
| `pnpm build` | pass | |
| `pnpm --filter @kilo/desktop build:web:full` | pass | `dist/storybook/index.html` present |
| `pnpm e2e --trace off` | pass | 4/4 |
| `cd analytics && uv run pytest` | pass | 15 passed |
| `actionlint` | not run | not installed in the review environment. GitHub parsed the workflow and ran every job. |
| CI run 49484692084 (push, cc51291) | success | |
| CI run 49485014738 (push, bce08c1) | success | checks and e2e |
| CI run 49484702191 (workflow_dispatch, cc51291; ci.yml is identical at bce08c1) | failure | `checks` success, `e2e` success, `build-web` success (artifact `kilo-web`, 2.4 MB), `build-windows` success (artifact `kilo-windows`, 4.7 MB), `build-ios` success (`** BUILD SUCCEEDED **`, artifact `kilo-ios`, 1.6 MB), **`build-android` failure** (F1) |

I did not trigger a second dispatch on bce08c1. The workflow file is byte-identical to the one at cc51291, and the job fails in the SDK setup step, before any code from the later commits is used, so a rerun would fail the same way.

## Round-2 findings: status

| Round-2 finding | Fix task | Status | Evidence |
| --- | --- | --- | --- |
| F1 `build-android` fails | K-PLT-011 | **open** | The `tools` error is gone, but the same step now fails on `platforms;android-37`. See F1 below. |
| F2 dispatch and push cancel each other | K-PLT-011 | closed | The group is now `ci-${{ github.event_name }}-${{ github.ref }}`. Push run 49485014738 (07:06:26) started while dispatch 49484702191 (07:04:24) was running. Both completed and neither was cancelled. |
| F3 own-event echo rejected; id reuse counted as duplicate | K-PLT-012 | closed | P12: echoing own events gives `{imported:0, duplicates:2, rejected:[]}`. P19a (IndexedDB, reopened): 3 own events, 1 remote event and the same remote event again give `{imported:1, duplicates:4, rejected:[]}`, and `verify()` is ok. P9, P20 and P21 (id reuse against a remote event, against a local event, and inside one batch): rejected with "id reused with different content". Mutating the hash comparison to `if (true)` fails 2 tests. |
| F4 full scan per import | none (sync milestone) | open, carried | P11: 16.4 ms to import 1 event into a store of 5 000, against 0.3 ms for an append. |
| F5 totals differ from the displayed lines | K-DSY-003 | closed | TicketPanel and DayClose now add up the cent-rounded lines. Tests with `PROD` stubbed show 3,84 € for lines displayed as 1,01 + 2,68 + 0,15. P23 adds a negative line under PROD and the total still matches. A residue in the DayClose cash gap: F3. |
| F6 envelope-only validation | none (sync milestone) | open, carried | P10 unchanged: an extra field, an empty `sale.completed` payload and `2026-02-30` are imported. |
| F7 genesis rule untested | K-PLT-012 | closed | The test now re-hashes the forged event. Mutating only the `importRemote` genesis check (line 180) fails 2 tests, one per backend. |
| F8 DS lint coverage, RULES wording | K-DSY-003 (wording) | closed for the wording | R-A4 now states what ESLint flags and what it misses. The lint gaps themselves remain, as documented. |
| F9 boundaries, missing briefs and reports | orchestrator | partly closed | Briefs exist for all three fix tasks. Routing moved to STATUS.md. There are still no agent reports in the repo (see F5 below). |
| F10 money input edge cases | K-DSY-003 | closed, residue in F4 | A 17-key entry on the PaymentPanel keypad stops at `999999999` and renders. `parseCents` caps at 9 integer digits and stays a safe integer. `WeighingLabel` throws a RangeError for `123`, `001234`, `12a45`, `''`, Arabic-Indic digits, a trailing newline and a leading space (P26). |
| F11 `VITE_STORYBOOK_URL` undocumented | K-PLT-011 | closed | Documented in `docs/harness/CI.md`. |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-011 | `build-android` green on GitHub | **no** | Run 49484702191, job 152337559051 (F1) |
| K-PLT-011 | Concurrency group per event and ref | yes | ci.yml:9; runs above |
| K-PLT-011 | `VITE_STORYBOOK_URL` documented | yes | CI.md "Environment variables" |
| K-PLT-011 | actionlint green | not verified | not installed here; GitHub accepted the workflow |
| K-PLT-011 | Local lint, typecheck and test unaffected | yes | table above |
| K-PLT-012 | Own identical events count as duplicates; a non-identical local-device event stays rejected | yes | P12, P19a, P19b (an own-device seq 4 that was never stored is rejected with "event claims the local device"), P19c |
| K-PLT-012 | Id reuse rejected with « id reused with different content » | yes | test, P9, P20, P21, mutation |
| K-PLT-012 | Re-hashed genesis test fails without the check | yes | mutation of line 180 fails 2 tests |
| K-PLT-012 | Both Memory and IndexedDB stores | yes | `describe.each(factories)`; P19 runs on IndexedDB |
| K-PLT-012 | db test, typecheck, lint, prettier | yes | table above |
| K-DSY-003 | Totals equal displayed lines in dev and PROD | yes | 2 tests with `vi.stubEnv('PROD', true)`, P23 |
| K-DSY-003 | `parseCents` and Numpad capped; PaymentPanel never throws on any key sequence | yes | Numpad, PaymentPanel and eur tests; P24, P25 |
| K-DSY-003 | WeighingLabel throws unless `itemCode` is 5 digits | yes | test, P26 |
| K-DSY-003 | RULES R-A4 and INDEX wording | yes | diff of RULES.md:10 and INDEX.md rows for Numpad, TicketPanel, PaymentPanel, DayClose and WeighingLabel |
| K-DSY-003 | DS test, typecheck, build-storybook, lint, prettier | yes | `build:web:full` includes the Storybook build |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | There is still no update or delete API. Every probe that rejects events (P1, P2, P6, P8, P8c, P9, P10, P19, P20, P21) ends with `verify()` ok. P5, a simulated day of 400 sales and 400 stock moves on IndexedDB, verifies in 25 ms. P19d: the next local append after the echoes gets seq 4 and the chain verifies. |
| 2 | Sale never waits on the network | not applicable (no sale path) | No network code was added. `importRemote` still shares the append queue (F4 carried). |
| 3 | Frozen price snapshots | not applicable | Types unchanged. |
| 4 | Scale weight unmodified | ok (DS) | Weights stay strings. `Numpad` docs still say it never edits a scale weight. |
| 5 | Rounding up, margin at or above target | ok (reference) | `packages/core` and `analytics/` are unchanged in this range. pytest is green. |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | |
| 8 | No out-of-stock product in a top slot | ok (reference) | Unchanged. |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | No storage path was added. Id-reuse events are rejected, never overwrite, and the stored count is unchanged (P20, P21). |

Money without floats: `eur.ts` uses only integer operations. `parseCents` now always returns a safe integer. The shared `money-sources.test.ts` still passes.

Design system and app: `apps/desktop/src` is unchanged in this range. A grep for hex, rgb, px, `style=` and raw elements returns nothing.

Boundaries: 4fd1986 (build-agent) touches only `.github/workflows/ci.yml` and `docs/harness/CI.md`. 126fda1 (backend-builder) touches only `packages/db/src/`. 57a2cbc (design-system-agent) touches only `packages/design-system/` and `docs/design-system/`. All three lie inside their owners' paths.

## Findings

### F1 [BLOCKER] `build-android` still fails in SDK setup, now on `platforms;android-37`

- Where: `.github/workflows/ci.yml:120-122`
- Reproduction: run 49484702191, job 152337559051, step "Run android-actions/setup-android@v3". Log excerpt:

  ```
  Found preinstalled sdkmanager in /usr/local/lib/android/sdk/cmdline-tools/latest with following source.properties:
  Pkg.Revision=20.0
  Wrong version in preinstalled sdkmanager
  Downloading commandline tools from https://dl.google.com/android/repository/commandlinetools-linux-12266719_latest.zip
  ...
  [command]/usr/local/lib/android/sdk/cmdline-tools/16.0/bin/sdkmanager platform-tools
  [command]/usr/local/lib/android/sdk/cmdline-tools/16.0/bin/sdkmanager platforms;android-37
  Warning: Failed to find package 'platforms;android-37'
  Error: The process '/usr/local/lib/android/sdk/cmdline-tools/16.0/bin/sdkmanager' failed with exit code 1
  ```

- Expected: the debug APK builds and the artifact `kilo-android` is uploaded. Plan goal (m0-foundations.md:10) and scope (:49).
- Actual: the job stops in the setup step. `pnpm install`, `cap add android`, `cap sync` and `gradlew assembleDebug` have still never run anywhere. The version choice is right: I extracted the Capacitor 9.2.0 Android template and it has `compileSdkVersion = 37`, `targetSdkVersion = 37`, AGP 9.4.1 and Gradle 9.8.2. The problem is how the packages get installed. The action ignores the runner's preinstalled cmdline-tools 20.0 and downloads its pinned default 12266719, which is cmdline-tools 16.0. That older sdkmanager cannot find `platforms;android-37`. Either the package needs a newer sdkmanager, or it is published under a different path. Recent platforms use a minor-versioned path such as `android-36.1`, and the log shows Android SDK Preview license text. I could not query the SDK repository from the review environment (dl.google.com is blocked), so the exact package path is unconfirmed.
- Hint (not prescriptive), in order of preference:
  1. Drop `android-actions/setup-android`. Use the runner's SDK (`$ANDROID_HOME`, cmdline-tools/latest 20.0). Add a diagnostic step, `"$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --list | grep -E "platforms;android-3[6-9]|build-tools;3[6-9]"`, then install exactly the paths it lists. You could also accept licenses with `yes | sdkmanager --licenses` and let AGP auto-provision the missing platform.
  2. Or keep the action and set `cmdline-tools-version` to a current build, with package paths taken from `sdkmanager --list`.
  3. Or, if SDK 37 turns out to be preview-only on the repository, override `compileSdkVersion` and `targetSdkVersion` in `variables.gradle` after `cap add`, or pin Capacitor to a version whose template targets a stable SDK. This one needs the human: see the open questions.
- Process note: the brief allowed reasoning from the template when no SDK was available locally. That reasoning picked the right API level but not an installable package path. A diagnostic `--list` step, run once on the runner before committing to a path, would have caught this. This is the second failed attempt at the same job, so under CLAUDE.md's model policy the orchestrator decomposes the task before a third attempt.

### F2 [MINOR] Carried: `importRemote` cost (round-2 F4) and envelope-only validation (round-2 F6)

- Where: `packages/db/src/event-store.ts:138` (`backend.all()` inside `enqueue`), `validateEventShape`
- Reproduction: P11 (16.4 ms per import at 5 000 events), P10 (three structurally invalid events are imported).
- Expected and actual: as in round 2. These are scheduled for the sync milestone and listed here so they are not forgotten.

### F3 [MINOR] DayClose cash gap is computed from raw micros, not the displayed amounts

- Where: `packages/design-system/src/components/DayClose/DayClose.tsx:30` (`const gap = assertMicros(counted) - assertMicros(expected)`)
- Reproduction: P22. `expected={1_005_000}` and `counted={1_010_000}` display « Espèces attendues 1,01 € », « Espèces comptées 1,01 € » and the warning « Écart de caisse : 0,01 € ».
- Expected: the gap banner agrees with the two amounts shown above it. Compute it as `microsToCents(counted) - microsToCents(expected)`, the same way as the F5 fix, or assert that both are cent-aligned.
- Actual: the Z screen shows two equal amounts and a one-cent gap. MINOR because counted and expected cash are cent-aligned in practice and there is no consumer yet. It matters once M2 wires up the Z closing.

### F4 [MINOR] `PaymentPanel` displays an over-long received string but treats it as 0

- Where: `packages/design-system/src/components/eur/eur.ts` (`parseCents`, over-long input gives 0); `PaymentPanel.tsx:29` (`defaultReceived` is not bounded)
- Reproduction: P24. `<PaymentPanel total={19_275_000} defaultReceived="999999999999" />` shows « Reçu 999999999999 € » and « Reste à payer 19,28 € » on the same screen. Also `parseCents('000000000123')` returns 0, and `parseCents('999999999,999')` drops the third decimal and returns `99999999999`.
- Expected: invalid input is visibly invalid, or is clamped the same way the keypad clamps it. The parse never contradicts the display.
- Actual: it fails safe (validation stays disabled), and the keypad itself cannot produce these strings. Only a programmatic `defaultReceived` can. MINOR.

### F5 [MINOR] No agent reports in the repo for the fix tasks

- Where: `docs/plans/m0-foundations/` (briefs only)
- Expected: each task's report in the `docs/harness/templates/agent-report.md` format, so the reviewer can check each claim. That matters most for K-PLT-011's account of what it could and could not reproduce locally.
- Actual: briefs exist for K-PLT-011, K-PLT-012 and K-DSY-003, but there are no reports. I checked claims against the code and CI only.

### F6 [NIT] Leftovers in the money helpers and TicketPanel

- `isCentAligned` (`eur.ts:39`) is no longer used or exported now that `assertCentAligned` is gone. It is dead code.
- The F3 test "own events echoed back are duplicates, altered ones are rejected" alters `actor` without re-hashing. The altered event is rejected for "hash mismatch", not by the new id-reuse branch, so that assertion does not exercise the new rule. The id-reuse test does: mutating that branch fails it.
- TicketPanel shows « Remise −0,00 € » for a discount under half a cent (P23). The condition is `discount > 0` on micros rather than on the rounded cents.

## Fix tasks (when CHANGES_REQUESTED)

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| (new, required) | build-agent | sonnet | F1 | First, one dispatch run with a diagnostic step that prints `sdkmanager --list` (installed and available platforms, build-tools) from the runner's own cmdline-tools/latest, before any package path is chosen. Then a single `workflow_dispatch` run on the working branch with `build-android` green, the artifact `kilo-android` containing `app-debug.apk`, and `build-web`, `build-windows` and `build-ios` still green. Per the model policy this is the second failure of the same job, so the orchestrator should split it into (a) the SDK provisioning diagnosis and (b) the Gradle build. |
| (optional) | design-system-agent | sonnet | F3, F4, F6 first and third bullets | `pnpm --filter @kilo/design-system test typecheck`. DayClose with expected 1 005 000 and counted 1 010 000 shows the success banner. PaymentPanel with a 12-digit `defaultReceived` does not display an amount it does not use. |

Only the first row is required for APPROVE.

## Probes run

Event-store probes live in `/tmp/claude-0/s/018977975287/scratchpad/probes3`: the round-2 set retargeted to the round-3 worktree, plus `r3.probe.test.ts`. The DS probes ran once inside the scratch worktree and were deleted; their output is in `/tmp/claude-0/s/018977975287/scratchpad/ds-probe-r3.txt`.

- P1, P2, P3, P3b, P6, P8, P8c and P10: same results as in round 2. Every forged or malformed event is rejected or isolated, and `verify()` is ok. P4 throws as intended (round-1 F13).
- P5: simulated day on IndexedDB, 800 events. `verify()` ok in 25 ms; appends take 0.36 ms on average and 0.47 ms at 801 events.
- P7: two tabs on the same device. 4 of 10 appends are rejected and the chain stays intact (round-1 F10, still deferred to M2).
- P9, P20, P21: id reuse (remote, local, within one batch) is rejected and the stored count is unchanged.
- P11: import cost at 5 000 events, 16.4 ms (F2).
- P12, P19a: own-event echo on Memory and on a reopened IndexedDB counts as duplicates, with no rejections.
- P19b: an own-device seq 4 event, correctly hashed but never stored, is rejected ("event claims the local device").
- P19c: an own event with altered content is rejected, both un-rehashed ("hash mismatch") and re-hashed ("id reused with different content"). P19d: the next local append gets seq 4 and the chain verifies.
- Mutations in the scratch worktree, each reverted:
  - the genesis check at line 180 only: 2 tests fail;
  - the id-reuse hash comparison forced to duplicate: 2 tests fail;
  - removing the local-device rejection: 2 tests fail.
- P22: DayClose gap from raw micros (F3).
- P23: TicketPanel under PROD with a refund line of −1 005 000 and a discount of 4 000 micros. The total is 1,67 € (2,68 − 1,01), which is consistent, and the panel shows « −0,00 € » for the discount (F6).
- P24: a 12-digit `defaultReceived` is displayed but parsed as 0 (F4). With « 19,28 » received for an unaligned total of 19,275 €, the change is 0,00 € and validation is enabled.
- P25: Numpad `,` `5` `5` `5` gives `0,` then `0,5` then `0,55`, so the decimals limit holds. `parseCents` returns 0 for `'000000000123'` and `'-5'`, 1 200 for `' 12 '` and 150 for `'1.5'`.
- P26: WeighingLabel accepts `12345` (EAN `2112345001005`) and throws a RangeError for Arabic-Indic digits, a trailing newline and a leading space.
- Capacitor 9.2.0 Android template (extracted from `@capacitor/cli/assets/android-template.tar.gz`): compileSdk and targetSdk 37, minSdk 26, AGP 9.4.1, Gradle 9.8.2.

## Open questions for the human

- Android (F1): if SDK 37 is not installable as a stable package on the GitHub runner, do you prefer (a) building against whatever SDK the runner provides by overriding `compileSdkVersion` and `targetSdkVersion`, (b) pinning Capacitor to an older major (STATUS already lists "pin to 7 if preferred"), or (c) accepting M0 with Android deferred and the job marked non-blocking?
- Still open from earlier rounds: the floor-price reading, the arrival score shape, when to anchor the chain head (fiscal), confirmation of "DS money props are integer micro-euros", and `hatchling` as the analytics build backend.
