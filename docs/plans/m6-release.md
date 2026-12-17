# Plan: M6 First release

- Slug: m6-release
- Date: 2026-12-16
- Branch: kilo/m6-release
- Status: APPROVED (human, 2026-12-16: "Once a milestone is done, continue to the next one until we have a first release published")

## Goal

Publish Kilo's first release on GitHub: a tagged version whose release page carries the Windows installer, the web
build, the Android and iOS builds, a packaged server that runs without the repository, checksums and release notes.
The release is a pilot release: builds are unsigned (signing keys and certificates are deferred) and the app says so.
The M5 review leftovers and the design-system polish ship with it.

## Spec references

- « Plan de livraison » phase 5 (pilot in two stores) and the cross-cutting acceptance criteria (kept green)
- docs/harness/CI.md « TODO: signing and release »
- docs/plans/post-mvp-checklist.md (F8 version scheme, M5-7 packaged server)

## Modules involved

- platform: release workflow, packaged server, release notes, version 0.6.0, in-app « À propos »
- design-system: blocking dialog variant, progress bar, copy icon
- docs: changelog, install guide download section, runbook fixes

## Tasks

| ID | Module | Owner | Model | Depends on | Acceptance (command or test) |
| --- | --- | --- | --- | --- | --- |
| K-DSY-017 | design-system | design-system-agent | sonnet | none | `Dialog` blocking variant (no actions, no Escape), `ProgressBar`, `copy` icon; indexed, stories, tests |
| K-PLT-072 | platform | backend-builder | sonnet | none | packaged server: `pnpm --filter @kilo/server package` builds `kilo-server-<version>/` runnable with `node`, version and migrations found without the repo; test that starts it and reads `/health` and `/setup/status` |
| K-PLT-073 | platform | backend-builder | sonnet | none | R2-F2 restore warns on the `kilo_app` fallback; R2-F4 `roleRefusals` fails closed; server tests |
| K-PLT-074 | platform | build-agent | sonnet | K-PLT-072 | `.github/workflows/release.yml`: on tag `v*`, reuses the CI jobs, adds the server package, names assets with the version, writes `SHA256SUMS`, creates the GitHub Release with notes from `CHANGELOG.md`; `workflow_dispatch` makes a draft (dry run); a smoke job starts the packaged server |
| K-PLT-075 | platform | frontend-builder | sonnet | K-DSY-017 | Réglages « À propos »: version, channel « pilote », build date and commit, unsigned-build « Décision provisoire » notice, link to the release notes; trial load dialog uses the blocking variant and `ProgressBar`, blocker covers nodes added later and global key listeners (R2-F3); installer copy buttons use the icon |
| K-PLT-076 | platform | build-agent | haiku | K-PLT-072, K-PLT-074, K-PLT-075 | `CHANGELOG.md` (0.1.0 to 0.6.0 from the milestone packets), version 0.6.0 everywhere, install guide « Télécharger » section (release assets, server package, checksums), runbook §9 dialog text (R2-F1) |

## Waves

1. Wave 1: K-DSY-017, K-PLT-072, K-PLT-073
2. Wave 2: K-PLT-074, K-PLT-075
3. Wave 3: K-PLT-076, then `/test`, `/review` until APPROVE
4. Release (orchestrator, after APPROVE, merge to main and main CI green): annotated tag `v0.0.1` on main under the human's GitHub profile, push the tag, watch the release workflow, check the release page and every asset (download, checksum, server package starts), record the URL in STATUS.

## Risks and assumptions

- Unsigned Windows installer: SmartScreen warns. Unsigned Android debug APK: install from unknown sources. iOS: simulator build only (no device install without signing). All three stated in the release notes and the install guide.
- The packaged server bundles production `node_modules` (pnpm deploy); size and platform: pure JS dependencies only (`fastify`, `pg`), so one archive works on Linux, macOS and Windows with Node 22.
- Docker Hub anonymous pull rate limit failed main run 49897049103 (postgres:17): K-PLT-074 moves the CI services to a mirror.
- The release job needs `contents: write` only in `release.yml`; CI keeps `contents: read`.

## Deferred, non-blocking (human rule 2026-12-16)

Added to `docs/plans/post-mvp-checklist.md`: M6-1 code signing (Windows certificate, Tauri updater keys, Android keystore and AAB, iOS signing and TestFlight); M6-2 automatic updates; F8 version scheme (first release 0.0.1). The app shows M6-1 as « Décision provisoire » in « À propos ».

## Decisions needed from the human

- None blocking. Defaults: version and tag `0.0.1` / `v0.0.1` (human decision 2026-12-16, replacing 0.6.0), release title « Kilo 0.0.1 (pilote) », published as a normal release (not a draft) with « pilote, builds non signés » in the notes.

## Definition of done

- All tasks DONE and verified
- `/test` green
- `/review` APPROVE
- Human review packet written
- Merged to the working branch and main, main CI green
- GitHub Release `v0.6.0` published with all assets, checksums verified

## Build notes

- K-PLT-075: « À propos » sits in Réglages, which only the manager role can open (`can(role, 'settings')`). Orchestrator decision: accepted for the pilot (support asks the manager for the version); a version line reachable by every role is a post-pilot UX item, not a permission change.
- K-PLT-074: release workflow not runnable before merge to main; the first real run is the `v0.6.0` tag. CI push trigger ignores `v*` tags so only `release.yml` runs on a tag.
- K-PLT-076: changelog maps M3 to 0.3.1 (M3 had no version of its own); accepted. `apps/server`, `apps/desktop` package.json and `Cargo.toml` stay 0.0.0: the app version comes from the root package.json, the packaged server writes the release version into its own package.json, the installer version from tauri.conf.json (now 0.6.0).
- /test on a2c74a5: lint, typecheck, prettier clean; core 646, design-system 383, db 457+1 skipped, server 335 (PostgreSQL), desktop 336, scripts 5, pytest 166, build OK, e2e 29, packaged server smoke 0.6.0 OK.

## Review round 1 fixes (CHANGES_REQUESTED, docs/reviews/m6-release-round-1.md)

| ID | Owner | Model | Closes |
| --- | --- | --- | --- |
| K-PLT-077 | build-agent | sonnet | F1 BLOCKER (CI push filter), F6, N2 macOS, N3 CI.md |
| K-PLT-078 | frontend-builder | sonnet | F2 MAJOR, N1, N3 desktop |
| K-PLT-079 | backend-builder | haiku | F3, F4, N2 README/start.cmd, N3 restore |
| K-DSY-018 | design-system-agent | sonnet | F5 (KeyValueList) |
| K-PLT-080 | frontend-builder | sonnet | F5 (AboutPanel uses KeyValueList), after K-DSY-018 |
| orchestrator | | | F7 (checklist M5-7 DONE) |

## Human test of the dry-run release, and review round 3

- The human installed the 0.6.0 dry-run Windows app and server: the installer could not reach `http://<LAN IP>:3000` (Tauri CSP allowed only https). K-PLT-082 fixed the CSP, Android cleartext and iOS ATS.
- Round 3 (CHANGES_REQUESTED): pairing and sync still refused http to a LAN address. Provisional decision under the human rule on deferred security (2026-12-16): option A, http allowed to LAN hosts only, UI hint « Décision provisoire (M6-6) ». Fixes: K-PLT-083 (backend, URL rule and banner), K-PLT-084 (frontend, pairing errors and hint), K-PLT-085 (iOS ATS, firewall and docs).
- Human request: main got the branch before review round 4 finished (896e3b6) so the human could run a Release dry run; release 0.0.1 draft run 49935858025.
- Round 4 (CHANGES_REQUESTED): full human path verified in a simulated Windows app; F1 MAJOR installer sends secrets to public http. Fixes: K-PLT-088 (installer guard), K-PLT-089 (docs), K-PLT-090 (flake root cause), K-PLT-091 (banner). Dotless names stay accepted (store hostnames), documented.
- Round 4 fixes merged: K-PLT-088 (bc36600), K-PLT-089 (7ba8a26), K-PLT-091 (df43784, isLanHost moved to @kilo/core so the packaged server can use it). K-PLT-090: flake not reproduced in 20 loaded runs, no change; K-PLT-086's timeout is a no-op (accepted, comment wrong). Release 0.0.1 draft run 49935858025 green, 8 assets, checksums OK, packaged server smoke 0.0.1 OK; human testing it.
