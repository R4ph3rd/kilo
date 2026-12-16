# Task brief: K-PLT-059 Restore a workstation from the cloud backup, UI

- Module: platform
- Agent: frontend-builder
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, wave 2 (read the K-PLT-059 note)
- Branch: kilo/m5-pilot

## Goal

Spec acceptance: « Sauvegarde cloud restaurée avec succès lors d'un test sur un poste vierge ». On a blank workstation, a manager restores the store from the server: pair, pull the whole store with visible progress, check the chain, then sign in. Placeholder M5-1: the restored workstation becomes a new register; the lost register's chain ends where the server copy ends.

## Read first (max 5)

1. CLAUDE.md
2. docs/plans/m5-pilot.md (K-PLT-059 note), docs/plans/post-mvp-checklist.md (M5-1)
3. docs/modules/platform.md (sync, pairing, « Backup and restore », fiscal chain, key and tillLocked)
4. apps/desktop/src/features/sync/ (FirstRunScreen, PairingForm, SyncPanel) and apps/desktop/src/app/sync.tsx
5. packages/db/src/sync/engine.ts (status, pull) and the `auditChain` command in packages/db/src/kilo

Also, for UI: docs/modules/design-system.md, docs/design-system/RULES.md, docs/design-system/INDEX.md.

## Owned paths (may edit)

- apps/desktop/src/ (new `features/restore/` or within `features/sync/`, i18n)

## Acceptance criteria

1. On the first-run screen, « Restaurer ce poste depuis la sauvegarde » next to normal pairing: explains when to use it (workstation replaced or wiped), takes the server URL and a pairing code.
2. After pairing, shows pull progress (events received, from the engine status), then a summary of what was restored (products, lots, stock lines, tickets, last closure date) and the result of the local chain audit (blocking items listed; warnings shown). Failure to reach the server or an audit with blocking items is explained, with retry; nothing is ever deleted.
3. If the store pulled has registers, the manager may pick « Ce poste remplace la caisse … » (list of the store's other registers seen in the pulled events); the choice is journaled as a `tech.event` (use an existing kind or the closest; if a new JET kind is needed, escalate rather than editing packages/db). The new register creates its own signing key as usual (D-F5 flow).
4. `ProvisionalNotice` (« Décision provisoire », « en cours de validation ») stating M5-1 in one sentence.
5. Then the normal sign-in with the store's existing users (pulled).
6. `restore.test.tsx` with a fake transport serving a pre-built store log (use `@kilo/db` memory store and commands to build it): progress, summary counts, audit clean, a tampered log producing a blocking audit item, the replaced-register choice journaled. `pnpm --filter @kilo/desktop test`, typecheck, lint green.

## Out of scope

- Server backup and restore CLI (K-PLT-056 is done). The end-to-end acceptance with a real server (K-PLT-061).

## Escalate if

- Pulling a whole store on first pairing is not what the engine already does (then describe the gap; it belongs to backend-builder).

## Working rules

- Setup: `git fetch origin kilo/m5-pilot && git switch -C $(git branch --show-current) origin/kilo/m5-pilot`, confirm HEAD includes "M5 plan and post-MVP checklist", then `pnpm install --frozen-lockfile`.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply the placeholder named in `docs/plans/post-mvp-checklist.md` and say so in the report.
- Commit on your task branch with `K-<MOD>-<NNN>: <summary>` and these trailers, never push:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- PostgreSQL for tests: `sudo bash scripts/dev-postgres.sh` (or as root), then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`. Playwright: Chromium is preinstalled, never run `playwright install`, pass `--trace off`, set `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` if needed; check no stale `vite preview` runs before e2e.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
