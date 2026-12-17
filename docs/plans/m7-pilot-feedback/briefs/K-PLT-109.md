# Task brief: K-PLT-109 Docs accuracy (round 1 F1 guide, F3, F5) and launcher smoke stdin

- Module: platform · Agent: build-agent · Model: sonnet · Round 1 fix

## Owned paths

- CHANGELOG.md, docs/pilot/install.md, scripts/smoke-launcher.mjs (and its test if any), .github/workflows only if a smoke step needs the same stdin change.

## Input

Read docs/reviews/m7-pilot-feedback-round-1.md (F1, F3, F5). Merged since: K-PLT-108 (Réglages › Application mobile shows « Adresse du serveur », « Code à usage unique », « Texte de configuration » with a « Copier le texte » button; on the phone the paste field is « Texte de configuration »; a QR from another store is refused), K-PLT-110 (Kilo Serveur starts the server automatically when its window opens, remembers the port, stops it gracefully when the window closes or on « Arrêter »; it does not start at login: checklist M7-7; in `--launcher` mode the server stops on a `stop` stdin line or stdin EOF).

## Acceptance criteria

1. scripts/smoke-launcher.mjs: since K-PLT-110, `--launcher` stops on stdin EOF, so spawn with a piped stdin (not `ignore`), wait for the status line, then write `stop\n` and assert exit code 0 within 10 s (fallback kill and fail if not). Run it locally against a packaged server (`pnpm --filter @kilo/server package`, then `node scripts/prepare-launcher-resources.mjs --platform linux-x64 ...` as K-PLT-103 did, then the smoke). Check any other CI step that runs `--launcher`.
2. CHANGELOG 0.0.2: 20 remarks (not 19); M7-3 wording matches the checklist (label stored in the signed sale, not shown at the till or on the ticket); provisional list includes M7-4 to M7-7; Kilo Serveur auto-start and the iOS paste path described.
3. install.md: the Kilo Serveur section says one « code d'installation » (no « jeton »), the server runs while the Kilo Serveur window is open, it starts by itself when the window opens, reopen Kilo Serveur after a restart of the computer (no start at login yet); the « Application mobile » section uses the real labels above and the copy-text path for iOS.
4. `node --test scripts/*.test.mjs`, `node scripts/check-workflows.mjs`, `pnpm exec prettier --check .` pass.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "Checklist: M7-7", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens (new in K-DSY-019: `ActionFeedback {message, tone, duration=2500, triggerKey, onDismiss, overlay}`, exported `QrCode {value,size,label}`, `SearchField fullWidth`, `TicketLine quantity?: string`, TicketPanel « 1 ligne », `DiscountDialog presets?: {id,label,mode,value:string}[]` with `onConfirm(preset?)`, icons `trend-down` and `settings`). A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green: you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-109: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
