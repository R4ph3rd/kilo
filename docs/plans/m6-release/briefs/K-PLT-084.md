# Task brief: K-PLT-084 Installer pairing errors and LAN http hint

- Module: platform · Agent: frontend-builder · Model: sonnet · Closes: round 3 F1 (UI part)

## Owned paths

- apps/desktop/src/

## Acceptance criteria

1. When pairing after install (« Associer cette caisse maintenant ») or from the pairing screen fails, the message says why: unsafe address (the error from `assertSecureServerUrl`), unreachable server, refused code. No more generic-only « L'association a échoué » when the reason is known. Tests per reason.
2. When the server address entered (installer step and pairing screen) is plain `http://` to a non-localhost LAN host, show a compact `ProvisionalNotice` « Décision provisoire (M6-6) » : la caisse communique avec le serveur en clair sur le réseau du magasin ; à n'utiliser que sur un réseau de confiance ; HTTPS possible via un reverse proxy (guide d'installation). Use `isLanHost` from `@kilo/db` if K-PLT-083 has exported it on the base branch, otherwise a local pure helper with a TODO to switch (report which). Test.
3. All strings via fr-FR i18n keys; design-system components only.
4. `pnpm --filter @kilo/desktop test`, typecheck, lint, prettier green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, HEAD must include "M6 review round 3 fix briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, your module doc, and the named findings in `docs/reviews/m6-release-round-3.md`.
- Provisional security decision (orchestrator, under the human rule of 2026-12-16 that security questions do not block and get a placeholder plus a UI hint): **option A**. Tills may pair and sync over plain `http://` to a server on the store LAN (private, link-local or `.local` addresses). Public `http://` stays refused. Checklist item M6-6.
- No new dependency. No edit outside the owned paths.
- Commit with `K-PLT-084: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push, never tag.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails, then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test` and `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
