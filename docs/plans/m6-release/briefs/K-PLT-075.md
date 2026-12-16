# Task brief: K-PLT-075 « À propos », trial dialog polish, copy icons

- Module: platform · Agent: frontend-builder · Model: sonnet · Plan: docs/plans/m6-release.md, wave 2 · Branch: kilo/m6-release

## Goal

Before the first release: users and support must see which version and channel they run and that builds are unsigned; the trial load dialog must use the new design-system pieces and block the app fully (review M5 round 2 F1, F3); installer copy buttons get the icon.

## Read first

1. CLAUDE.md, docs/reviews/m5-pilot-round-2.md (F1, F3), docs/plans/post-mvp-checklist.md (M6-1, M6-2)
2. docs/modules/design-system.md, docs/design-system/RULES.md, INDEX.md (`Dialog` `blocking`, `ProgressBar`, icon `copy`)
3. apps/desktop/src/features/settings/ (SettingsScreen, TrialDatasetPanel.tsx and its LoadBlocker), app/version.ts, apps/desktop vite config (read-only: what is injected at build time)
4. apps/desktop/src/features/installer/SecretField.tsx

## Owned paths

- apps/desktop/src/
- apps/desktop/vite.config.ts and apps/desktop/globals.d.ts (exception granted: only to inject build date and commit, e.g. `__KILO_BUILD__` from `GITHUB_SHA` or `git rev-parse`, with a safe fallback)

## Acceptance criteria

1. Réglages « À propos » panel, visible to every signed-in role: software version (`SOFTWARE_VERSION`), channel « pilote », build date and short commit, a compact `ProvisionalNotice` (M6-1: builds non signés, Windows may warn, Android debug APK, iOS simulator only; M6-2: mises à jour manuelles depuis la page de publication), and the address of the release notes (`https://github.com/R4ph3rd/kilo/releases`) as text with a copy button (no external navigation required).
2. Trial load: `<Dialog blocking>` with `<ProgressBar>` (determinate from `onProgress`, indeterminate before the first count); no more « Patientez » buttons. The blocker also covers nodes added to `body` during the load (e.g. a MutationObserver marking them inert) and stops global key listeners (capture-phase keydown handler that stops propagation outside the dialog), removed after.
3. Installer `SecretField` and any other copy button use `icon="copy"`.
4. Tests: À propos content per role, build info fallback; trial dialog blocking (no buttons, ProgressBar values, a node added during the load is inert, a keydown on window during the load does not reach a global listener); existing trial tests still pass. Desktop tests, typecheck, eslint, prettier green; `pnpm --filter @kilo/desktop build` OK.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, confirm HEAD includes "M6 plan", then `pnpm install --frozen-lockfile`.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply the placeholder named in `docs/plans/post-mvp-checklist.md` and say so in the report.
- Commit on your task branch with `K-<MOD>-<NNN>: <summary>` and these trailers, never push:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- PostgreSQL for tests: `sudo bash scripts/dev-postgres.sh` (or as root), then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`. Playwright: Chromium is preinstalled, never run `playwright install`, pass `--trace off`, set `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` if needed; check no stale `vite preview` runs before e2e.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
- Never write files outside your worktree (no redirects to /, no unset $TMPDIR paths).
