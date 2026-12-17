# Task brief: K-DSY-019 Design-system updates for the pilot feedback

- Module: design-system · Agent: design-system-agent · Model: sonnet · Wave 1 (contract for wave 2)

## Owned paths

- packages/design-system/, docs/design-system/

## Acceptance criteria

1. Item 17: new indexed `ActionFeedback` component: a small success (or error) message shown next to or under the control that triggered it, `role="status"`, auto-dismiss after a short delay (default about 2.5 s, prop), no layout jump (reserve space or overlay anchored to the trigger). Story, tests (shows, hides after the delay with fake timers, announces). Add a rule to RULES.md: success confirmations of a user action use `ActionFeedback` next to the action; the global `Toast` stays for system events only.
2. Item 16: `Select` and every text dropdown in the system get proper left padding (token). Check each component that renders a native select or a dropdown list.
3. Item 4: `SearchField` never truncates its placeholder « Rechercher un produit » at its default width; add a `fullWidth` (or similar) option.
4. Item 6: `TicketLine` quantity (count or weight) is visually prominent (size/weight/contrast tokens), story updated.
5. Item 7: wherever the system renders a line count (TicketPanel or other), singular is « 1 ligne », plural « N lignes » (or the label comes from the app with a count; say which).
6. Item 8: `DiscountDialog` accepts `presets?: { id, label, mode: 'percent'|'amount', value }[]`, rendered as `Chip`s between the value input and the %/montant switch; choosing one fills mode and value and reports the preset id/label in the confirm callback. Tests.
7. Item 11: icons for a stock loss (a downward trend or a gap; not a bin) and a gear/settings icon, if missing. Icon set and INDEX updated.
8. Item 14: export `QrCode` from the package index as an indexed component (props `value`, `size`, accessible label), INDEX entry, story.
9. `pnpm --filter @kilo/design-system test`, typecheck, eslint, prettier green; desktop typecheck still green (`pnpm -r typecheck`).

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "M7 plan", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint where the UI is affected.
- Commit with `K-DSY-019: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`. Playwright: never `playwright install`, `--trace off`, `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`.
- Never write files outside your worktree; do not try to delete files outside it.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash. For a contract task, list the exported API precisely (names, props, types): the next wave is briefed from it.
