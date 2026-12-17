# Task brief: K-PLT-105 Pairing returns the role; mobile device keeps its identity on re-pairing

- Module: platform · Agent: backend-builder · Model: sonnet · Wave 2 fix · Item 14 (escalations 2 and 5 of K-PLT-097)

## Owned paths

- apps/server/ (pairing, routes, repository and its tests), packages/db/ only if the sync client pairing types live there, docs/modules/platform.md (« Mobile setup QR » section).

## Problem

1. `POST /pair` returns `{storeId, deviceId, token}` without the role; the desktop detects a mobile device by the `mobile-` prefix.
2. After « Se déconnecter » on the phone, the local event store keeps events written under `mobile-<uuid-1>`; re-scanning a new QR gives `mobile-<uuid-2>`, and the desktop `foreign` guard refuses the pairing. No data may be deleted (invariant 10).

## Acceptance criteria

1. `/pair` (and the pairing result type) includes `role: 'manager'|'register'|'mobile'`.
2. `/pair` accepts an optional `deviceId` when the code's role is `mobile`: if that device id is a known `mobile-…` device of the same store (previously paired with role mobile, not revoked), the new token is issued for that same device id (the previous token(s) of that device are revoked); otherwise (unknown id, other store, non-mobile device, malformed) the request still succeeds with a fresh `mobile-<uuid>` (never let a mobile code take over a manager/register identity). The code stays single use and 5 minutes.
3. Tests: role in the response for each role; reuse of a known mobile id; refusal to reuse a register/manager id or another store's id; old token rejected after reuse; existing pairing tests unchanged. `pnpm --filter @kilo/server test` (and db if touched), typecheck, eslint, prettier green.
4. Report the exact request/response shapes for the frontend follow-up.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "K-DSY-020 and K-PLT-105 briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens (new in K-DSY-019: `ActionFeedback {message, tone, duration=2500, triggerKey, onDismiss, overlay}`, exported `QrCode {value,size,label}`, `SearchField fullWidth`, `TicketLine quantity?: string`, TicketPanel « 1 ligne », `DiscountDialog presets?: {id,label,mode,value:string}[]` with `onConfirm(preset?)`, icons `trend-down` and `settings`). A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green: you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-105: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
