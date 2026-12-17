# Task brief: K-PLT-108 Mobile setup without a camera; normalised request address

- Module: platform · Agent: frontend-builder · Model: sonnet · Round 1 fix · docs/reviews/m7-pilot-feedback-round-1.md F1 (UI), F2, F8

## Owned paths

- apps/desktop/src/features/settings/MobileSetupPanel.*, apps/desktop/src/features/installer/MobileScan.*, i18n keys `settings.mobile.*`, `installer.mobile.*`.

## Acceptance criteria

1. F1: next to the QR, the panel shows the setup text (`kilo-setup:1?...`) with a copy button (`ActionFeedback` « Copié »), and also the server address and the code in readable form, so a phone without camera scan (iOS) can paste the text. The phone paste field label and hint match what the panel shows. Test: a device without `BarcodeDetector` pairs from the pasted text with `role: 'mobile'`.
2. F2: the mobile-pairing-code request is built from the normalised server address (`normalizeServerUrl` in `app/serverUrl.ts`); test with a saved `http:10.1.2.3:3000` → request goes to `http://10.1.2.3:3000/v1/...`.
3. F8: after `/pair`, if the returned `storeId` differs from the QR's `store`, refuse with a clear message (no identity stored). Test.
4. Full desktop tests, typecheck, lint.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "M7 round 1 fix briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens (new in K-DSY-019: `ActionFeedback {message, tone, duration=2500, triggerKey, onDismiss, overlay}`, exported `QrCode {value,size,label}`, `SearchField fullWidth`, `TicketLine quantity?: string`, TicketPanel « 1 ligne », `DiscountDialog presets?: {id,label,mode,value:string}[]` with `onConfirm(preset?)`, icons `trend-down` and `settings`). A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green: you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-108: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
