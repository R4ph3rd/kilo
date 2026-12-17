# Task brief: K-PLT-094 Mobile setup QR payload

- Module: platform · Agent: backend-builder · Model: sonnet · Wave 1 · Item 14

## Owned paths

- packages/core/, packages/db/, apps/server/, docs/modules/platform.md

## Goal

A manager in Réglages shows a QR code; the iOS/Android app scans it and is set up (paired) until it logs out. It will be used to scan received orders.

## Acceptance criteria

1. Read the existing pairing flow (server pairing codes, `pair` CLI, device pairing in `packages/db/src/sync`, desktop pairing screen) and reuse it. A paired manager device can request a new one-time pairing code from the server (add an authorised endpoint if none exists; role manager only; short expiry, single use).
2. A pure, versioned payload format: e.g. `kilo-setup:1?url=<server url>&code=<one-time code>&store=<store id>`, with `encodeSetupPayload` / `parseSetupPayload` in `@kilo/core` (validates the URL with the same LAN/https rule as pairing). Never include a long-lived token.
3. Tests: payload round-trip and refusal of bad input; endpoint authorisation (manager ok, cashier refused, expired/used code refused); server tests with PostgreSQL green; db, core, typecheck, eslint, prettier green.
4. Security: placeholder (code lifetime, who can see the QR) reported for the checklist (M7-1).
5. Report the exact API for the UI task.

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
