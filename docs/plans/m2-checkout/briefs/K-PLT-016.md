# Task brief: K-PLT-016 CI nits from the M0 review

- Module: platform. Agent: build-agent. Model: haiku. Plan: docs/plans/m2-checkout.md, wave 1.

## Read first
docs/reviews/m0-foundations-round-4.md (F7, F8, F9), .github/workflows/ci.yml, .github/workflows/android-sdk-probe.yml.

## Owned paths
`.github/**`, `docs/harness/CI.md`.

## Requirements
- F7: `permissions: {}` at the top of android-sdk-probe.yml.
- F8: the Android APK upload uses `if-no-files-found: error`. Check the other release uploads and apply the same.
- F9: the licence acceptance step must not hide failures. Use `yes | sdkmanager --licenses > /dev/null` and let the step fail on a non-zero exit. If `yes` gets SIGPIPE under pipefail, handle that explicitly instead of using `|| true`.

## Acceptance
actionlint (binary at /tmp/claude-0/s/018977975287/scratchpad/al/actionlint if present) and `pnpm exec prettier --check .github docs/harness` exit 0.

## Report
Commit `K-PLT-016: CI nits from M0 review (F7-F9)` (no push). Agent-report format.
