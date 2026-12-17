# Task brief: K-PLT-101 « Kilo Serveur » launcher app shell

- Module: platform · Agent: backend-builder · Model: sonnet · Wave 1 · Item 20

## Owned paths (exceptions granted by the orchestrator)

- new `apps/server-launcher/` (its `package.json`, `src-tauri/`, a placeholder `src/` with a minimal page; the real UI is K-PLT-102), `pnpm-workspace.yaml` only if the workspace glob does not already include it. No CI files (K-PLT-103).

## Goal

A desktop app « Kilo Serveur » (Tauri 2, same versions as `apps/desktop/src-tauri`, no new crate beyond what Tauri itself provides: if a sidecar or shell plugin crate is needed, report it as an escalation before adding it) that starts the packaged Kilo server with a bundled Node runtime, without any command line for the user.

## Acceptance criteria

1. Tauri app `fr.kilo.serveur`, product name « Kilo Serveur », one small window. Resources: the packaged server folder (`kilo-server-<v>/` from `pnpm --filter @kilo/server package`) and a Node 22 runtime binary are bundled as resources/sidecar; paths and the expected layout documented in `apps/server-launcher/README.md` so K-PLT-103 can place them in CI (`node` / `node.exe` downloaded from nodejs.org).
2. Rust side: on app start, spawn `node dist/main.js --launcher` from the bundled server folder with `KILO_CONFIG` set to the per-user app data dir (`kilo-server.json` there) and `PORT` default 3000; read stdout lines prefixed `KILO_LAUNCHER ` (contract in K-PLT-100's brief), forward each parsed JSON to the webview as an event (`kilo://status`); expose commands `start_server`, `stop_server`, `server_state`; stop the child process when the window closes (ask for confirmation in the UI, K-PLT-102). Never write the setup token to disk or logs.
3. Tests: Rust unit tests for line parsing (prefix filter, malformed JSON ignored); `cargo check` and `cargo test` in `apps/server-launcher/src-tauri` pass locally (Linux); `pnpm -r typecheck` and lint still green.
4. Report the exact event and command names/payloads for K-PLT-102, and the resource layout for K-PLT-103.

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
