# Task brief: K-PLT-124 Kilo Serveur: a deleted database is not « PostgreSQL introuvable »

- Module: platform (server, launcher) · Agent: backend-builder · Model: sonnet · Wave 4 · Bug reported by the human 2026-12-17

## Owned paths (granted for this task)

- `apps/server/src/` (startup and launcher reporting: `main.ts`, `launcher.ts`, `config.ts` and their tests). NOT `setup.ts`: K-PLT-123 is editing the setup API in parallel. If you need a setup change, describe it in the report.
- `apps/server-launcher/src/` (UI model, i18n, tests).
- `apps/server-launcher/src-tauri/` only if the restart flow needs it.
- `docs/pilot/install.md` (troubleshooting section), `docs/modules/platform.md`.

## Bug

The human deleted the Kilo database in PostgreSQL, then started Kilo Serveur again. It showed « PostgreSQL est introuvable. Installez PostgreSQL et vérifiez qu'il est démarré, puis redémarrez le serveur. », although PostgreSQL is installed and running.

Cause: `apps/server-launcher/src/model.ts` `describeError` maps every PostgreSQL-related code to that message, via `PG_CODES` (including `3D000` « database does not exist », the `28xxx` auth errors and `57Pxx`) and `PG_WORDS`.

## Acceptance

1. **Precise diagnosis.** The server, in launcher mode, reports a structured error code at startup (check the existing K-PLT-100 `error` payload). The launcher shows a distinct French message for each case:
   - PostgreSQL not reachable (`ECONNREFUSED`, `ENOTFOUND`, `ETIMEDOUT`, `EHOSTUNREACH`, `ECONNRESET`, `57P03`): keep « PostgreSQL est introuvable » with the hint about starting the service.
   - Database missing (`3D000`): « La base de données Kilo est introuvable », with « Elle a peut-être été supprimée. Vous pouvez réinstaller le serveur : vos réglages actuels seront archivés. »
   - Login refused (`28P01`, `28000`): « PostgreSQL refuse le compte Kilo » (the role was deleted or its password changed), with the same reinstall option.
   - Any other error: the generic message, with the code shown for support.
   Test each mapping, and keep the `postgres` flag semantics used elsewhere in the UI.
2. **« Réinstaller » action** for the database-missing and login-refused cases:
   - Confirmation dialog. Then the server's config file is **archived** by renaming it to `*.archive-<YYYYMMDD_HHMM>`, never deleted (invariant 10; same convention as K-PLT-123).
   - The server restarts in setup mode, so the installer flow (desktop « Installer le serveur » / setup URL shown by the launcher) can run again.
   - The launcher then shows the setup-mode state it already knows, with the setup address and code.
   - Implement the archive and restart through the server, e.g. a `--reset-config` CLI flag or a launcher stdin command handled by the server, so the logic and its tests live in `apps/server`. Paths come from the existing config resolution.
3. If PostgreSQL is reachable but the database is missing, the server must not crash-loop. It exits once with the code, and the launcher shows the state above.
4. Tests:
   - server unit tests: code extraction, the config archive (temp dir, original kept under the new name, a second run works);
   - an integration test with PostgreSQL: config pointing to a dropped test database gives `3D000` and the launcher error payload;
   - launcher model and App tests for each message and the Réinstaller flow.
   Run `pnpm --filter @kilo/server test` (PostgreSQL), `pnpm --filter @kilo/server-launcher test`, typecheck, `pnpm lint`, prettier.
5. `docs/pilot/install.md`: troubleshooting entries « La base de données Kilo est introuvable » and « PostgreSQL refuse le compte Kilo », in French, for non-technical staff.

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`. HEAD must include "M8: brief K-PLT-124". Then run `pnpm install --frozen-lockfile`.
- PostgreSQL: run `bash scripts/dev-postgres.sh` if `pg_isready -h localhost` fails. Use `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test` and `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- No new dependency. No edit outside the owned paths. Never drop a database or role.
- Commit with `K-PLT-124: <summary>` and the trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`. Never push. Add files by name.

## Report

Use the format in docs/harness/templates/agent-report.md, with the commit hash.
