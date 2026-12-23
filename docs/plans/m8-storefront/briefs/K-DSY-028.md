# Task brief: K-DSY-028 Ticket swipe actions, scrolling ticket panel, tile tap feedback, pin-edit icon

- Module: design-system · Agent: design-system-agent · Model: sonnet · Wave 4 (human feedback 2026-12-17, items 1, 2, 11, 12)

## Owned paths

packages/design-system/, docs/design-system/.

## Human feedback (verbatim intent)

- (1) Ticket line shows only the product name: no « 3,000 kg × 12,00 €/kg », no « Tare … · Net … · Origine … » sub-lines on the ticket (quantity and line total stay on the right as today if the line has them; check TicketLine props and offer a `compact`/name-only mode or make the meta optional, app decides).
- (2) Selecting a ticket line has a padding bug and there is no visible selection state. Remove the selected state, its buttons, and the trash icon button. Instead, **swiping the line sideways** (pointer drag/touch to the left) reveals two small round buttons « Remise » and « Supprimer », with an animation of bubbles that slide in, **stretch slightly and bounce** (reference: a mail app where a swiped row reveals a big rounded pill action; here two small round IconButtons in Kilo style, danger tone for Supprimer). Release past a threshold keeps them open; tap elsewhere or swipe back closes; only one line open at a time (parent-controlled `openId` or a context). Accessibility: the actions must be reachable without a swipe (keyboard: focusing the line and pressing ArrowLeft/Enter opens them, Escape closes; or an always-present visually-hidden `menu` button announced to screen readers); `prefers-reduced-motion` → no stretch/bounce, simple reveal. Pointer events (mouse drag works too on desktop), no new dependency, transforms only (60 fps), touch-action pan-y so vertical scroll still works.
- (11) Pin-edit toggle in the catalogue: replace the gear with a **pencil with a pin** icon (new icon `pin-edit`, original drawing in the icon set style). Tapping a `ProductTile` plays a short temporary selection animation (press scale + stroke flash ~250 ms) and must NOT leave a persistent stroke/selected border afterwards (if ProductTile has a sticky `selected` styling used for this, make the flash a separate transient state; keep `selected` only for pin-edit mode if that is its purpose).
- (12) The ticket must never exceed the screen height: `TicketPanel` keeps header, **total and CTAs always visible**, and the lines list scrolls inside (min-height 0 flex chain, sticky footer). The newest added line scrolls into view.

## Acceptance

- TicketLine: name-only display supported; swipe actions API e.g. `actions={{ onDiscount, onRemove }}`, `open`, `onOpenChange`; labels via props (French defaults « Remise », « Supprimer »). Remove/deprecate the selected state and trash button (update every story/test; the app task K-POS-033 adapts the desktop).
- TicketPanel scroll behaviour; ProductTile transient press feedback; `pin-edit` icon (update icon count tests).
- Stories: « POS/Ticket swipe » interactive story, long ticket (30 lines) story showing the scroll with fixed footer at 1280×800 and a tablet size 1024×768.
- Tests (pointer drag simulation, threshold, single-open, keyboard path, reduced motion), INDEX.md, RULES/guides. Screenshots under packages/design-system/test-results/k-dsy-028/ (including mid-swipe frames). Report exact props.

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`, HEAD must include "M8: wave 4 briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md (goal and decisions D1-D8) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens. A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green (port 4173 may be held by a stale preview from another worktree: then run with a config copy outside the repo on a free port): you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-DSY-028: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
