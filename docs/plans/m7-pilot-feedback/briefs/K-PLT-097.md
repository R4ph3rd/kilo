# Task brief: K-PLT-097 Mobile setup QR in Réglages and mobile pairing by scan

- Module: platform · Agent: frontend-builder · Model: sonnet · Wave 2 · Item 14

## Owned paths

- apps/desktop/src/features/settings/ (a new panel; K-PLT-096 moves DynamicSettings out of SettingsScreen.tsx in parallel, keep your SettingsScreen edit to adding one panel), apps/desktop/src/features/installer/ and apps/desktop/src/features/auth/ for the mobile pairing path, apps/desktop/src/app/ only for a mobile-role access rule, i18n keys `settings.mobile.*`, `installer.mobile.*`, e2e specs it breaks.

## Input

K-PLT-094 (merged): `@kilo/core` `encodeSetupPayload` / `parseSetupPayload` (`kilo-setup:1?url=...&code=...&store=...`); server `POST /v1/stores/:storeId/mobile-pairing-codes` (manager device bearer token; returns `{code, storeId, role:'mobile', expiresAt}`, 5 minutes, single use), then `POST /pair` with the code returns a `mobile` device token. Read docs/modules/platform.md « Mobile setup QR ».

## Acceptance criteria

1. Réglages has a « Application mobile » panel (manager): button « Afficher le QR » requests a code, shows `QrCode` with `encodeSetupPayload(...)`, the expiry countdown, a « Nouveau code » action, and a « Décision provisoire » hint (checklist M7-1: one-time code, security review pending). Offline or unpaired store: clear message, no crash.
2. Mobile app (the same web build inside Capacitor; detect it as the existing code does, or via a narrow-viewport/`Capacitor` global check): the first-run screen offers « Scanner le QR de configuration ». Scanning uses the camera through the browser `BarcodeDetector` API when available (no new dependency), with a fallback text field to paste the `kilo-setup:1?...` text. It parses with `parseSetupPayload`, refuses insecure URLs (reuse `serverUrlProblem`), pairs with `/pair`, stores the device token as the existing pairing does, and the session stays until « Se déconnecter » (logout clears the mobile token).
3. A mobile-role device lands on Réception (scanning received orders) and does not see register, closing, pricing or Gestion screens.
4. Tests: QR panel (mock fetch), payload parse/pair flow including expired code and insecure URL errors, logout clears the session, access rule for the mobile role. Camera access is mocked.
5. Report precisely which native permissions the camera needs (Android `CAMERA`, iOS `NSCameraUsageDescription` text) for K-PLT-098.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "Merge K-PLT-101", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens (new in K-DSY-019: `ActionFeedback {message, tone, duration=2500, triggerKey, onDismiss, overlay}`, exported `QrCode {value,size,label}`, `SearchField fullWidth`, `TicketLine quantity?: string`, TicketPanel « 1 ligne », `DiscountDialog presets?: {id,label,mode,value:string}[]` with `onConfirm(preset?)`, icons `trend-down` and `settings`). A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green: you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-097: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
