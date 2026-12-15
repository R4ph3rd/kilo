# M0 Foundations: human review packet

Verdict of the automated review: **APPROVE** (round 4, `docs/reviews/m0-foundations-round-4.md`).
Merged into `main` from the working branch `claude/vibrant-rubin-wv6b4n` after the verdict.

## What M0 delivers

- pnpm monorepo: `packages/core` (money, quantities, event types, hash chain), `packages/db` (event store with memory and IndexedDB adapters, projections), `packages/design-system` (tokens, 48 components, Storybook), `apps/desktop` (React shell, Tauri and Capacitor scaffolds), `apps/server` (Fastify), `analytics/` (Python reference pricing and scoring, golden vectors).
- Design system maintained in the repo and browsable in Storybook at `/storybook/` of the web build.
- CI (`.github/workflows/ci.yml`): checks (lint, typecheck, unit tests, Python tests, prettier) and Playwright e2e on every push and pull request. On push to `main` (and manual dispatch): web build with Storybook, Windows installers (MSI, NSIS), Android debug APK, iOS simulator build.

## Review history

| Round | Verdict | Main points |
| --- | --- | --- |
| 1 | CHANGES_REQUESTED | importRemote chain break, float money in DS, raw markup in app |
| 2 | CHANGES_REQUESTED | Android release job failing, minors |
| 3 | CHANGES_REQUESTED | Android still failing (SDK 37 package not found) |
| 4 | APPROVE | Android green: probe showed the runner names it `platforms;android-37.0` |

Round 4 was a 4th round you approved ("diagnose, then fix").

Evidence: dispatch run 49509322810 on 5fdfa8f, all six jobs green; artifacts kilo-web, kilo-windows, kilo-android (4.5 MB), kilo-ios.

## Please check by hand

1. Download `kilo-android` from the first `main` run and confirm it holds `app-debug.apk` (the sandbox cannot download artifacts).
2. Install the Windows MSI or NSIS installer and launch it.
3. Open `/storybook/` in the web artifact.

## Known minors carried to later milestones

- F2: `importRemote` reads the whole log and validates only the envelope (sync hardening, M1/M5).
- F3: DayClose cash gap computed from unrounded micros (can warn 0,01 € when both show 1,01 €).
- F4: PaymentPanel shows a 12-digit `defaultReceived` but treats it as 0 (fails safe).
- F5: agent reports are not archived in the repo.
- F6-F9: nits (unused helper, discount under half a cent shows −0,00 €, probe workflow `permissions: {}`, APK upload `if-no-files-found: error`, license step `|| true`).

## Open human decisions

See `docs/harness/STATUS.md` "Open escalations" and "Open human decisions": fiscal chain anchoring and closure format (FISCAL), scoring rule readings, weighed-label layout, Open Food Facts terms, Capacitor 9 toolchain (Node 24, Java 21), added dependencies, code signing.
