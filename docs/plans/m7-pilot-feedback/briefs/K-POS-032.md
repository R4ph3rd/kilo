# Task brief: K-POS-032 Catalogue fills its width; register follow-ups

- Module: pos · Agent: frontend-builder · Model: sonnet · Wave 2 fix · Items 19, 3, 10, 17 (follow-up of K-POS-031)

## Owned paths

- apps/desktop/src/features/pos/, apps/desktop/src/features/register/, i18n keys `pos.*`, e2e specs it breaks.

## Input

K-DSY-022 (merged): token `size-tile-w`, `<Grid min="size-tile-w" gap={3}>`, `ProductTile fluid`, `ScaleReadout onWeightDoubleClick?: () => void` (focusable, Enter and double-click). K-DSY-021: `DataTable rowLabel`, `Dialog info`.

## Acceptance criteria

1. Item 19: the catalogue, pinned and dynamic zones are `Grid min="size-tile-w"` of `ProductTile fluid`, so tiles fill the width at 1280 and 1920 px with no large empty band on the right. Invariant 7 (dynamic grid order frozen while a ticket is open; pinned zone never moves automatically) and invariant 8 unchanged; the DOM order of tiles is unchanged. Screenshots at 1280×800 and 1920×1080 under your worktree `apps/desktop/test-results/k-pos-032/` (git-ignored), listed in the report.
2. Item 3: replace the document-level `dblclick` listener in WeighPanel with `ScaleReadout onWeightDoubleClick` (only in a trial store); the « Saisir le poids » button can stay as the touch path.
3. Every `DataTable` with `onRow` in pos/ and register/ gets a meaningful `rowLabel` (RegisterScreen, PricesScreen, ReturnsScreen); information-only dialogs there use `Dialog info`.
4. Item 17: success confirmations still shown as `Toast` in ClosingScreen (and any other pos screen) become `ActionFeedback` near the trigger; blocking errors stay banners.
5. Tests for 1–4 (grid uses fluid tiles, typed weight via the readout prop, row keyboard access, feedback). Full `pnpm --filter @kilo/desktop test`, typecheck, lint; run `pnpm --filter @kilo/desktop e2e` (all specs) on a free port if 4173 is taken, and fix the pos specs you break.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "K-POS-032 brief", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens (new in K-DSY-019: `ActionFeedback {message, tone, duration=2500, triggerKey, onDismiss, overlay}`, exported `QrCode {value,size,label}`, `SearchField fullWidth`, `TicketLine quantity?: string`, TicketPanel « 1 ligne », `DiscountDialog presets?: {id,label,mode,value:string}[]` with `onConfirm(preset?)`, icons `trend-down` and `settings`). A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green: you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-POS-032: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
