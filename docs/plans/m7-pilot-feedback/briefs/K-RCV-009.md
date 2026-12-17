# Task brief: K-RCV-009 Réception details, stock icons, settings, filters and new product

- Module: receiving · Agent: frontend-builder · Model: sonnet · Wave 2 · Items 10 (réception), 11, 12, 13, 17

## Owned paths

- apps/desktop/src/features/receiving/, apps/desktop/src/features/stock/, i18n keys `rcv.*`, `stock.*`, `product.*` (add only for product), e2e specs it breaks. Read-only use of existing db queries; if a query is missing, escalate (do not edit packages/db).

## Acceptance criteria

1. Item 10: in Réception, the list of past deliveries has clickable rows (whole row, keyboard accessible) opening a detail view (panel or dialog from the design system) with the received lines: product, quantity, lot, DLC/DDM, cost.
2. Item 11: the stock loss action uses the `trend-down` icon (a drop), not a bin. The large « seuil de stock bas » button is replaced by a `settings` gear icon button opening a « Réglages du stock » panel with the low-stock threshold (and any other existing stock settings).
3. Item 12: stock filters: « Sous le seuil » and « Par DLC » (sort: expired first, then nearest DLC/DDM, then the rest, then products without date), combinable with the existing search.
4. Item 13: a « Nouveau produit » action in Stock opens a product creation form (reuse `ProductForm` where possible), with a link from Réception to it; the product appears immediately in Stock and the register catalogue.
5. Item 17: success confirmations use `ActionFeedback` near the trigger.
6. Tests for each item.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "Merge K-PLT-101", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens (new in K-DSY-019: `ActionFeedback {message, tone, duration=2500, triggerKey, onDismiss, overlay}`, exported `QrCode {value,size,label}`, `SearchField fullWidth`, `TicketLine quantity?: string`, TicketPanel « 1 ligne », `DiscountDialog presets?: {id,label,mode,value:string}[]` with `onConfirm(preset?)`, icons `trend-down` and `settings`). A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green: you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-RCV-009: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
