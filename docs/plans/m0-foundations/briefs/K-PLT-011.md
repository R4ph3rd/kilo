# Task brief: K-PLT-011 Fix the Android release job and CI concurrency

- Module: platform. Agent: build-agent. Model: sonnet. Plan: m0-foundations, review round 2.
- Closes: round 2 F1 (BLOCKER), F2.

## Goal
`build-android` is green on GitHub and dispatch runs are not cancelled by push runs.

## Read first
CLAUDE.md, docs/reviews/m0-foundations-round-2.md (F1, F2), .github/workflows/ci.yml, docs/harness/CI.md, /tmp/claude-0/s/018977975287/scratchpad/android.log (failing log).

## Owned paths
`.github/**`, `docs/harness/CI.md`, `apps/desktop/package.json` scripts, `apps/desktop/capacitor.config.ts`, `scripts/**`.

## Requirements
- F1: `android-actions/setup-android@v3` fails installing the legacy `tools` package. GitHub `ubuntu-latest` already ships an Android SDK (`$ANDROID_HOME`); remove the action or call it with an explicit `packages:` list that does not include `tools` (e.g. `platform-tools platforms;android-35 build-tools;35.0.0` matching what Capacitor 9's generated project requires — check Capacitor 9's compileSdk/targetSdk and Gradle/AGP requirements). Then the never-run steps `cap add android`, `cap sync android`, `./gradlew assembleDebug` must work: reproduce locally as far as possible (`npx cap add android` in a scratch copy needs only Node; Gradle needs Java 21 + SDK — if the SDK is not available locally, report ENV and reason carefully from Capacitor 9 docs/template in node_modules/@capacitor/android and @capacitor/cli templates). Make the APK path in the upload step match Gradle's output.
- F2: concurrency group `ci-${{ github.event_name }}-${{ github.ref }}`.
- Document `VITE_STORYBOOK_URL` in CI.md (round 2 F11).
- actionlint passes.

## Acceptance
actionlint green; local `pnpm lint typecheck test` unaffected. The orchestrator will push and dispatch to confirm the job on GitHub.

## Report
Commit `K-PLT-011: fix Android release job, dispatch concurrency` (no push). Agent-report format.
