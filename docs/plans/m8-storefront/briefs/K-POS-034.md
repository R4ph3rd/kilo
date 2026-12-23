# Task brief: K-POS-034 Recover an interrupted ticket, bag tares setting, trial data with bins and prices

- Module: pos (db) · Agent: backend-builder · Model: sonnet · Wave 4 (human feedback 2026-12-17, items 6, 9, 10)

## Owned paths

packages/db/, packages/core/ (if a pure rule is needed), docs/modules/pos.md (and platform.md for the trial data). Not analytics/ (escalate fixture changes as a request to analysis-agent with the exact fields needed).

## Items

- (9) When the app restarts with an open ticket, it is recorded as abandoned and the banner says « Un ticket ouvert a été interrompu et enregistré comme abandonné. » with « Compris ». The human wants an action to **recover** the ticket (or dismiss). Provide a db command, e.g. `recoverAbandonedTicket(ticketId)`, that opens a **new** open ticket with the same lines (current prices? NO: invariant 3, keep the line snapshots of the abandoned ticket if still valid for the same day; if the price changed since, use the snapshot and flag it — decide, document, test), linked to the abandoned one (`recoveredFrom`). Append-only (invariant 1): the abandonment stays in history; recovering twice is refused; only the latest abandoned ticket of the register on the same business day can be recovered. Plus a query giving the recoverable abandoned ticket. Fiscal: abandoned and recovered tickets are not sales; if NF525 treatment is unclear, placeholder and list it.
- (10) Store settings for bag tares: « Sac kraft » and « Sac plastique » tare in grams (defaults e.g. 8 g and 3 g, Décision provisoire), set from Gestion, read by the POS weighing step. Use the existing settings mechanism (`settings.changed` keys, e.g. `tare:bag_kraft`, `tare:bag_plastic`), manager only, validation 0..200 g, query returning both with defaults.
- (6) « Dans le dataset, remplis des infos de bac de vrac pour que les sections soient remplies. Remplis des infos pour qu'il y ait des prix à afficher également. » Find which data the human sees when trying the app (trial datasets loaded from Réglages through `loadPilotDataset`, and/or any demo data); make sure that after loading the trial data the bulk-bin sections (Bacs de vrac in Stock/Réception) and the price screens (Prix: manual price entry, proposals, labels) show content for **both** trial stores: e.g. the greengrocer has no containers/bin fills today; open price proposals, validated prices for every sold product. If the fixture JSON lacks data, write the exact request (fields, counts) in the report for analysis-agent; fix what the loader can derive (e.g. every product gets its last price validated, bins created for bulk products from containers).

## Acceptance

db and core tests for each command and query; pilot seed tests asserting non-empty bins and prices for both stores; `pnpm --filter @kilo/db test`, `@kilo/core test`, typecheck, eslint, prettier; server tests unaffected (`ingest.test.ts` if new event types). Report exact APIs (the desktop task K-POS-033 is briefed from it).

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`, HEAD must include "M8: wave 4 briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md (goal and decisions D1-D8) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens. A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green (port 4173 may be held by a stale preview from another worktree: then run with a config copy outside the repo on a free port): you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-POS-034: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
