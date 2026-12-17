# Task brief: K-PLT-110 Kilo Serveur starts on open and stops gracefully

- Module: platform · Agent: backend-builder · Model: sonnet · Round 1 fix · item 20 (orchestrator decision), F7

## Owned paths

- apps/server-launcher/ (src/ and src-tauri/src/), apps/server/src/launcher.ts and its tests, i18n of the launcher (`apps/server-launcher/src/i18n/fr.ts`).

## Acceptance criteria

1. Orchestrator decision: opening Kilo Serveur starts the server automatically with the last used port (default 3000; remember the port in the launcher's app data, not in the server config). If the start fails (port busy, PostgreSQL missing), the window shows the error and the « Démarrer » button as today. Starting at login is NOT added (would need a new Tauri plugin dependency): note it for docs/plans/post-mvp-checklist.md.
2. F7: stop is graceful: in `--launcher` mode the server reads stdin and on a `stop` line (or stdin EOF) closes Fastify and the database pool and exits 0; the launcher writes `stop\n`, waits up to 5 s, then kills. Works the same on Windows and macOS (no POSIX signals needed). Tests in apps/server (launcher stdin stop) and Rust (`cargo test` for the stop sequence logic where testable).
3. `pnpm --filter @kilo/server test`, `pnpm --filter @kilo/server-launcher test`, `cargo check`/`cargo test` in apps/server-launcher/src-tauri, typecheck, lint, prettier. The launcher UI tests cover auto-start (mock) and the error path.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "M7 round 1 fix briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens (new in K-DSY-019: `ActionFeedback {message, tone, duration=2500, triggerKey, onDismiss, overlay}`, exported `QrCode {value,size,label}`, `SearchField fullWidth`, `TicketLine quantity?: string`, TicketPanel « 1 ligne », `DiscountDialog presets?: {id,label,mode,value:string}[]` with `onConfirm(preset?)`, icons `trend-down` and `settings`). A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green: you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-110: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
