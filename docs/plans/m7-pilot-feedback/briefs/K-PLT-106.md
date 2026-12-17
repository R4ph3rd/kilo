# Task brief: K-PLT-106 Mobile scan follow-up: CameraPreview, role, identity reuse

- Module: platform · Agent: frontend-builder · Model: sonnet · Wave 2 fix · Item 14

## Owned paths

- apps/desktop/src/features/installer/ (MobileScan and tests), apps/desktop/src/features/auth/, apps/desktop/src/app/access.ts and App.tsx (mobile detection only), i18n keys `installer.mobile.*`.

## Input

- K-DSY-020 (merged): `CameraPreview {stream?: MediaStream|null, label: string, state?: 'idle'|'active'|'error', errorText?: string}` from `@kilo/design-system`.
- K-PLT-105 (merged): `POST /pair` request `{code, deviceId?}`, response `{storeId, deviceId, token, role}`; `@kilo/db` `PairedIdentity.role`, `pairDevice(url, code, fetchFn?, previousDeviceId?)`. A known `mobile-…` id of the same store is reused when passed with a mobile code.

## Acceptance criteria

1. MobileScan renders the camera through `CameraPreview` (no raw `<video>`), stops all tracks on success, cancel and unmount.
2. A mobile device is detected by `identity.role === 'mobile'` (keep the `mobile-` prefix only as a fallback for identities stored before this change).
3. « Se déconnecter » on a mobile device keeps the previous device id (not a secret) in local storage; the next pairing passes it as `previousDeviceId`, so re-scanning a fresh QR re-pairs the same device and the `foreign` guard accepts it. Nothing is deleted locally (invariant 10).
4. Tests: CameraPreview used and tracks stopped; role-based detection; logout then re-pair with a new code keeps the same device id and is not refused as foreign (mock fetch); legacy identity without role still treated as mobile by prefix.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "K-PLT-106 brief", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens (new in K-DSY-019: `ActionFeedback {message, tone, duration=2500, triggerKey, onDismiss, overlay}`, exported `QrCode {value,size,label}`, `SearchField fullWidth`, `TicketLine quantity?: string`, TicketPanel « 1 ligne », `DiscountDialog presets?: {id,label,mode,value:string}[]` with `onConfirm(preset?)`, icons `trend-down` and `settings`). A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green: you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-106: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
