# Task brief: K-PRC-019 Prix table editing, Z details, late-close spacing

- Module: pricing · Agent: frontend-builder · Model: sonnet · Wave 2 · Items 10 (Z), 15, 17, 18

## Owned paths

- apps/desktop/src/features/pricing/, apps/desktop/src/features/pos/PricesScreen.tsx (the « Prix » screen, if that is the one the nav shows), apps/desktop/src/features/compliance/ (ClosuresPanel, ClosureHistory), i18n keys `prices.*`, `pricing.*`, `compliance.*`, e2e specs it breaks. K-POS-031 edits other files of features/pos in parallel: touch only PricesScreen.tsx there.

## Acceptance criteria

1. Item 15: on the Prix screen, remove the product dropdown and the price-per-kilo input; each price in the table is clickable and editable in place (Enter saves, Escape cancels, keyboard reachable); a search bar (`SearchField fullWidth`) at the top filters the rows. Price changes go through the existing command (invariant 3: labels and tickets keep their frozen price; rounding rules unchanged).
2. Item 10 (Conformité): clicking a Z (daily close) row opens its details (totals by payment and VAT rate, ticket count, period, signature/hash status) in a design-system panel or dialog.
3. Item 18: « Clôturé en retard » has spacing from the date (token spacing, not a hardcoded space).
4. Item 17: « Prix de « X » enregistré. » shows as `ActionFeedback` next to the edited cell.
5. Tests for each item.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "Merge K-PLT-101", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens (new in K-DSY-019: `ActionFeedback {message, tone, duration=2500, triggerKey, onDismiss, overlay}`, exported `QrCode {value,size,label}`, `SearchField fullWidth`, `TicketLine quantity?: string`, TicketPanel « 1 ligne », `DiscountDialog presets?: {id,label,mode,value:string}[]` with `onConfirm(preset?)`, icons `trend-down` and `settings`). A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green: you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PRC-019: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
