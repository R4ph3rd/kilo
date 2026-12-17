# Task brief: K-PLT-123 Installer: start over when existing data is found (archive, never delete)

- Module: platform (server, installer) · Agent: backend-builder · Model: sonnet · Wave 4 (human feedback 2026-12-17, item 14)

## Owned paths

apps/server/ (setup API), apps/desktop/src/features/installer/ (granted for this task: the installer wizard UI and its tests, i18n keys additive in apps/desktop/src/i18n/fr.ts), apps/server-launcher/src/ only if it shows the same state, docs/modules/platform.md, docs/pilot/install.md (section on reinstalling).

## Human feedback

« Lorsque je suis dans le processus d'installation et qu'il y a déjà des données qui ont été retrouvées (compte, base de données etc), il faut une action pour pouvoir supprimer ces données. »

## Decision (orchestrator, provisional, human gate noted)

Invariant 10 forbids an application path that deletes data. So the action is **« Repartir de zéro »**, which **archives** instead of deleting:
- existing Kilo database → renamed `<name>_archive_<YYYYMMDD_HHMM>` (ALTER DATABASE … RENAME, after terminating its connections), existing Kilo roles → renamed with the same suffix and NOLOGIN, an existing server config file → renamed `*.archive-<stamp>`; then the normal fresh install proceeds.
- shown when the setup check finds existing roles, database or config (« Le compte … existe déjà », « Ce serveur est déjà installé »); a confirmation dialog explains in French what is archived, where it stays, and that it can be restored by support (no data is lost); requires the setup admin credentials already used by the wizard; disabled while an install is in progress.
- the old behaviour (reuse existing) stays the default choice.
List in the report the placeholder for docs/plans/post-mvp-checklist.md (true deletion would need the human to amend invariant 10; archived databases take disk space).

## Acceptance

Setup API endpoint (protected exactly like the other setup endpoints), integration tests with PostgreSQL (existing db and roles → archived names exist, fresh install works, nothing dropped: assert the archived db still holds its events), unit tests for the wizard (button visible only when existing data found, confirmation, success feedback with `ActionFeedback`, error banner). Desktop installer e2e if one exists stays green. Server tests with PostgreSQL, desktop tests, typecheck, lint, prettier.

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`, HEAD must include "M8: wave 4 briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md (goal and decisions D1-D8) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens. A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green (port 4173 may be held by a stale preview from another worktree: then run with a config copy outside the repo on a free port): you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-123: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
