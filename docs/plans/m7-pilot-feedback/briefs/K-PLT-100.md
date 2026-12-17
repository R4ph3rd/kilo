# Task brief: K-PLT-100 Server status output for the launcher

- Module: platform · Agent: backend-builder · Model: sonnet · Wave 1 · Item 20 (contract for K-PLT-101/102)

## Owned paths

- apps/server/, docs/modules/platform.md

## Contract (fixed by the orchestrator; K-PLT-101 codes against it in parallel)

`node dist/main.js --launcher` (or env `KILO_LAUNCHER=1`) keeps everything as today, and additionally prints on stdout, one JSON object per line, prefixed by `KILO_LAUNCHER ` so the launcher can filter it from other logs:
- `{"type":"status","version":"0.0.2","state":"setup"|"running","port":3000,"localUrl":"http://localhost:3000","lanUrls":["http://192.168.1.20:3000"],"otherAddresses":["100.64.0.5"],"setupToken":"…"|null,"configPath":"…"}` at start, and again whenever the state changes (e.g. setup → running after the guided install, token consumed → null).
- `{"type":"error","message":"…","code":"EADDRINUSE"|…}` on fatal start errors (port in use, config unreadable), then exit non-zero.
In launcher mode the human banner and the setup token are NOT printed in plain text (only in the JSON line). Config location in launcher mode: `KILO_CONFIG` if set (the launcher sets it to a per-user app data folder).

## Acceptance criteria

1. Implement the contract; reuse `setup-banner.ts` address classification (`isLanHost` from `@kilo/core`).
2. Tests: status line at start in setup mode (token present), after a simulated install (state running, token null), error line on a busy port; the packaged server (`package.test.ts`) still boots with and without `--launcher`.
3. `pnpm --filter @kilo/server test` (with PostgreSQL), typecheck, eslint, prettier green. Document the flag in docs/modules/platform.md.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "M7 plan", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint where the UI is affected.
- Commit with `K-PLT-094: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`. Playwright: never `playwright install`, `--trace off`, `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`.
- Never write files outside your worktree; do not try to delete files outside it.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash. For a contract task, list the exported API precisely (names, props, types): the next wave is briefed from it.
