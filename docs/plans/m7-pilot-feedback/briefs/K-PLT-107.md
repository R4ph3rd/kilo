# Task brief: K-PLT-107 Adopt the new design-system pieces; M6 round-6 follow-ups

- Module: platform · Agent: frontend-builder · Model: sonnet · Wave 2 fix · Items 8, 10 and docs/reviews/m6-release-round-6.md F1, F2, F4

## Owned paths

- apps/desktop/src/features/compliance/, features/receiving/, features/management/, features/installer/, features/settings/, apps/desktop/src/app/ (server URL helpers only), apps/desktop/e2e/m5-acceptance.spec.ts, i18n keys of those features. NOT features/pos/ or features/register/ (K-POS-031 is still editing them).

## Input

K-DSY-021 (merged): `DataTable rowLabel?: (row) => string` (with `onRow`, rows become focusable, Enter/Space trigger, nested buttons no longer bubble to `onRow`); `Dialog info?: boolean`, `closeLabel?: string` (single close button, `onCancel`); icon `chevron-up`.

## Acceptance criteria

1. Every `DataTable` with `onRow` in the owned features gets a meaningful `rowLabel` (ClosureHistory Z rows, DeliveryStart rows). Remove the in-cell workaround buttons (« Détail », « Détails du Z ») only if the row is now fully keyboard reachable and tests prove it; otherwise keep them.
2. Information-only dialogs (Z details in ClosureHistory, DeliveryDetail) use `Dialog info` (no fake « Compris » confirm).
3. Gestion presets reorder: « Monter » uses `chevron-up` like « Descendre » uses `chevron-down`.
4. M6 round 6 F1: an address typed as `http:10.1.2.3:3000` (no `//`) must never produce a relative request. Requests from the installer, pairing and the saved sync/archive address are built from the parsed, normalised URL (`new URL(raw).origin` + path), and the normalised address is what gets saved after pairing. Tests with `http:10.1.2.3:3000`, `https:kilo.example`, and the round-5 cases (`//host`, `\\host`, `host:3000`) at screen and API level; no fetch to a relative or page-origin URL.
5. F2: remove the unused `isRefusedServerUrl` export if still unused.
6. F4: `apps/desktop/e2e/m5-acceptance.spec.ts` cleanup must not fail on a shared PostgreSQL where other schemas hold grants to `kilo_app`: e.g. `REASSIGN OWNED`/`DROP OWNED BY kilo_app` in the test database before `DROP ROLE`, and never let a cleanup error mask the test body result (report the body failure first). Run that spec.
7. `pnpm --filter @kilo/desktop test`, typecheck, `pnpm lint`, prettier; e2e specs you touched.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "K-PLT-107 brief", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens (new in K-DSY-019: `ActionFeedback {message, tone, duration=2500, triggerKey, onDismiss, overlay}`, exported `QrCode {value,size,label}`, `SearchField fullWidth`, `TicketLine quantity?: string`, TicketPanel « 1 ligne », `DiscountDialog presets?: {id,label,mode,value:string}[]` with `onConfirm(preset?)`, icons `trend-down` and `settings`). A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green: you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-107: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
