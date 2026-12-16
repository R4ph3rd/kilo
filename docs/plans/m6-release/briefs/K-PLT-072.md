# Task brief: K-PLT-072 Packaged server

- Module: platform · Agent: backend-builder · Model: sonnet · Plan: docs/plans/m6-release.md, wave 1 · Branch: kilo/m6-release

## Goal

The first release must ship a server that a store installs without cloning the repository (checklist M5-7). Produce a self-contained server folder (then archived by the release workflow) that runs with Node 22 on Linux, macOS and Windows.

## Read first

1. CLAUDE.md, docs/plans/m6-release.md
2. apps/server/package.json, src/main.ts, version.ts (reads the ROOT package.json three levels up: breaks outside the repo), migrate.ts (`MIGRATIONS_DIR`), config.ts, backup.ts, restore.ts, pair.ts, verify-archive.ts
3. apps/server/README.md, docs/pilot/install.md

## Owned paths

- apps/server/, packages/core/ (only if the server bundle needs a build tweak), docs/modules/platform.md, docs/pilot/install.md (server-package paragraph only)

## Acceptance criteria

1. `pnpm --filter @kilo/server package` produces `apps/server/release/kilo-server-<version>/` (git-ignored; if .gitignore needs a line, report it for build-agent) containing: built `dist/` with `@kilo/core` resolvable (e.g. `pnpm deploy --prod` or bundling core's dist), production `node_modules` (fastify, pg), `migrations/`, a `package.json` carrying the release version, `README.txt` (French: start, setup token, installer in the app, backup), `start.sh` and `start.cmd`, and the CLIs (`backup`, `restore`, `pair`, `verify-archive`) runnable as `node dist/<cli>.js`. No new dependency (pnpm deploy is built in).
2. The version is read from the package's own package.json when the repository root is absent; inside the repo behaviour is unchanged. Migrations found relative to `dist/`.
3. A test (`package.test.ts`, may be slow, document its time) builds the package into a temp dir outside the repo layout, starts `node dist/main.js` on a free port, reads `/health` and `/setup/status` (version equals the root version), and runs `verify-archive` expecting exit 2; skipped with a reason if the build tools are missing.
4. Server tests, typecheck, lint, prettier green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, confirm HEAD includes "M6 plan", then `pnpm install --frozen-lockfile`.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply the placeholder named in `docs/plans/post-mvp-checklist.md` and say so in the report.
- Commit on your task branch with `K-<MOD>-<NNN>: <summary>` and these trailers, never push:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- PostgreSQL for tests: `sudo bash scripts/dev-postgres.sh` (or as root), then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`. Playwright: Chromium is preinstalled, never run `playwright install`, pass `--trace off`, set `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` if needed; check no stale `vite preview` runs before e2e.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
- Never write files outside your worktree (no redirects to /, no unset $TMPDIR paths).
