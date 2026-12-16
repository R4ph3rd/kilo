# Task brief: K-PLT-076 Changelog, version 0.6.0, download docs

- Module: platform · Agent: build-agent · Model: haiku · Plan: docs/plans/m6-release.md, wave 3 · Branch: kilo/m6-release

## Goal

Make the tree ready for the `v0.6.0` tag: the release workflow (K-PLT-074) needs a `CHANGELOG.md` section `## [0.6.0]` and checks that the tag equals the root version. The pilot docs must tell a store where to download the builds and the server.

## Read first

1. CLAUDE.md, docs/plans/m6-release.md, docs/plans/milestones.md
2. `.github/workflows/release.yml`, `scripts/release-notes.mjs` (the exact heading format it parses), `docs/harness/CI.md` « Release process »
3. The human packets `docs/reviews/m0-…` to `m5-pilot-human-packet.md` (source of the changelog entries)
4. `docs/pilot/install.md` (§3), `docs/pilot/runbook.md` §9 (lines ~245-292), `docs/plans/post-mvp-checklist.md` (M6-1, M6-2)

## Owned paths (exceptions granted by the orchestrator for this task)

- `CHANGELOG.md` (new), root `package.json` version
- `packages/db/package.json` version and `packages/db/src/kilo/version.ts` (`KILO_SOFTWARE_VERSION`) — version string only
- `apps/desktop/src-tauri/tauri.conf.json` `version` field only (today 0.0.0, so the Windows installer would show 0.0.0)
- `docs/pilot/install.md`, `docs/pilot/runbook.md` (§9 and any version mention)

## Acceptance criteria

1. `CHANGELOG.md` in French, Keep a Changelog style, sections `## [0.6.0] - 2026-12-16` down to `## [0.1.0]`, one per milestone (M0 → 0.1.0 … M5 → 0.5.0, M6 → 0.6.0), each a short list of what a store gets, taken from the human packets and milestones.md. 0.6.0 lists: first public release (pilote), packaged server, À propos panel, blocking trial dialog with progress bar, restore refusal on an unusable app user, setup role check fails closed, CI mirror. Each section mentions the « Décisions provisoires » that still apply (unsigned builds M6-1, manual updates M6-2, fiscal items F1-F16 not certified). `node scripts/release-notes.mjs 0.6.0` prints the 0.6.0 section and exits 0.
2. Version 0.6.0 in: root package.json (`node scripts/version.mjs` prints 0.6.0), packages/db package.json, `KILO_SOFTWARE_VERSION`, tauri.conf.json. `git grep -n "0\.5\.0" -- ':!pnpm-lock.yaml' ':!docs/reviews' ':!docs/plans' ':!CHANGELOG.md' ':!**/Cargo.lock'` returns nothing. `pnpm install --frozen-lockfile` still passes (version bumps of workspace packages do not change the lockfile; if it does, run `pnpm install` and commit the lockfile).
3. `docs/pilot/install.md`: a new section « Télécharger Kilo » before « Récupérer et construire le serveur » listing the release page `https://github.com/R4ph3rd/kilo/releases`, each asset (`kilo-<v>-windows-setup.exe`, `-windows.msi`, `-web.zip`, `-android-debug.apk`, `-ios-simulator.zip`, `kilo-server-<v>.tar.gz` / `.zip`, `SHA256SUMS`), how to check a checksum on Windows (`certutil -hashfile <fichier> SHA256`) and Linux/macOS (`sha256sum -c SHA256SUMS --ignore-missing`), and the unsigned-build warnings (SmartScreen « Informations complémentaires » → « Exécuter quand même », Android « sources inconnues », iOS simulator only) as « Décision provisoire » (M6-1). The server part says: unpack `kilo-server-<v>`, Node 22 required, run `start.sh` / `start.cmd`, then continue at §5; building from source (old §3) stays as the alternative.
4. Runbook §9: the loading dialog has no buttons, shows a progress bar and « Chargement en cours : X sur Y. Ne fermez pas l'application. », and the app ignores clicks and keys until it ends (R2-F1). Check the wording against `apps/desktop/src/i18n/fr.ts` (`trial.progress.*`).
5. `pnpm exec prettier --check .`, `pnpm lint`, `pnpm -r typecheck`, `pnpm --filter @kilo/db test`, `pnpm --filter @kilo/server test` (version test; PostgreSQL optional, skips allowed) and `pnpm --filter @kilo/desktop test` green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, confirm HEAD includes "Merge K-PLT-075", then `pnpm install --frozen-lockfile`.
- No new dependency. No edit outside the owned paths; anything else is an escalation in the report.
- Fiscal and security questions do not block (human rule 2026-12-16): apply the placeholder named in `docs/plans/post-mvp-checklist.md` and say so.
- Commit on your task branch with `K-PLT-076: <summary>` and these trailers, never push, never tag:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- Never write files outside your worktree (no redirects to /, no unset $TMPDIR paths). Do not try to delete files outside it.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
