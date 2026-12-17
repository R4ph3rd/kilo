# Task brief: K-POS-030 Discount presets and trial manual weight (rules)

- Module: pos · Agent: backend-builder · Model: sonnet · Wave 1 · Items 3, 8

## Owned paths

- packages/core/, packages/db/, analytics/fixtures/ golden vectors only if a pure rule changes (report it)

## Acceptance criteria

1. Item 8: store-level discount presets: a list `{ id, label, mode: 'percent'|'amount', value }` stored as store configuration (append-only like other settings, invariant 1), editable by a manager, with defaults « Anti-gaspi » −50 % and « Offre de la semaine » −10 %. A discount applied from a preset keeps the preset label on the ticket line or discount event, frozen (invariant 3). Expose read/write through the same service layer the desktop uses for other store settings.
2. Item 3: a weighed sale line can carry a weight typed by hand only when the store is a trial store (`store.trial`); the line records `weightSource: 'manual'` (scale lines `'scale'` or unchanged default). Refused with a clear error otherwise. Scale readings are still never modified or rounded (invariant 4). Fiscal note: placeholder, report it for the checklist.
3. Tests for both (core rules and db round-trip); existing tests green: `pnpm --filter @kilo/core test`, `pnpm --filter @kilo/db test`, typecheck, eslint, prettier.
4. Report the exact API (function names, types, service methods) for the frontend tasks.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "M7 plan", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint where the UI is affected.
- Commit with `K-POS-030: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`. Playwright: never `playwright install`, `--trace off`, `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`.
- Never write files outside your worktree; do not try to delete files outside it.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash. For a contract task, list the exported API precisely (names, props, types): the next wave is briefed from it.
