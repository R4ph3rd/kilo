# Task brief: K-PLT-058 Guided server installer, UI

- Module: platform
- Agent: frontend-builder
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, wave 2 (read the K-PLT-058 note)
- Branch: kilo/m5-pilot

## Goal

Human decision: installing the store server must be a guided navigation, not a written procedure: explain each step, pre-check the database, pre-fill the recommended two-account setup, leave a custom install possible. Build the installer screens in the desktop and web app over the `/setup/*` API delivered by K-PLT-055.

## Read first (max 5)

1. CLAUDE.md
2. docs/plans/m5-pilot.md (K-PLT-058 note) and docs/plans/post-mvp-checklist.md (M5-2, M5-3)
3. packages/core/src/setup/index.ts (the contract: types, `SETUP_MESSAGE_KEYS`, recommended names)
4. apps/server/src/setup.ts and the « Server installation » section of docs/modules/platform.md (behaviour, errors, restartRequired)
5. apps/desktop/src/features/sync/FirstRunScreen.tsx and PairingForm.tsx (entry point, server URL handling)

Also, for UI: docs/modules/design-system.md, docs/design-system/RULES.md, docs/design-system/INDEX.md (Stepper, Banner, ProvisionalNotice, form fields).

## Owned paths (may edit)

- apps/desktop/src/ (new feature folder `features/installer/`, i18n keys in `i18n/fr.ts`, the first-run entry)
- apps/desktop/e2e/ (new `installer.spec.ts` only)

## Acceptance criteria

1. From the first-run screen, a secondary action « Installer le serveur du magasin » opens the installer (route or view; reachable without pairing, without signing in). Server URL field pre-filled with the pairing form's default.
2. Stepper with 7 steps: Bienvenue (what the server does, what is needed: PostgreSQL, an administrator account, the setup token from the server console, where to find it) · Base de données (host, port, administrator user and password pre-filled `localhost`, `5432`, `postgres`) · Vérifications (calls precheck; each item with icon by level, translated message for every `SETUP_MESSAGE_KEYS` key and a short fix hint; « Relancer les vérifications »; a `fail` blocks Next, a `warn` asks to confirm) · Comptes (choice Recommandé, pre-selected, showing `kilo_owner` and `kilo_app` with one sentence each on why two accounts, generated passwords shown masked with reveal and copy; Personnalisé with free fields and the single-account warning) · Récapitulatif · Installation (calls apply, shows each `SetupStepResult` as it is returned, `failedStep` with message and « Réessayer », which is safe because apply resumes) · Terminé (admin token and first pairing code shown once with copy buttons and a clear « notez-les maintenant », `restartRequired` message when true, next steps: pair this register now with the code, prefilled; set up backups, link to the runbook path `docs/pilot/runbook.md`).
3. `ProvisionalNotice` (title « Décision provisoire », tag « en cours de validation ») on Comptes (M5-2: setup token in the server console, secrets shown once, config file not encrypted) and on Terminé (M5-3: backups are the operator's responsibility, not encrypted).
4. The admin password is kept in memory only for the precheck and apply calls, never persisted, never logged; the setup token likewise. 401/403/429 answers are explained in French (wrong token, already installed, too many attempts with the wait).
5. Design system only (Stepper, fields, buttons, Banner, ProvisionalNotice), touch targets 48 px, strings through i18n.
6. `installer.test.tsx` (mocked fetch: happy path recommended, a failing check, custom single account warn, apply failure then retry, restartRequired, 401 and 429) and e2e `installer.spec.ts` against a mocked setup API (route interception). `pnpm --filter @kilo/desktop test`, typecheck, lint, e2e for the new spec green.

## Out of scope

- Server code (K-PLT-055 is done). Restore (K-PLT-059).

## Escalate if

- The contract lacks something the UI needs (ask, do not edit apps/server or packages/core).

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
