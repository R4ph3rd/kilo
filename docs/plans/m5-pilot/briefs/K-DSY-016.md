# Task brief: K-DSY-016 Provisional decision notice

- Module: design-system
- Agent: design-system-agent
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, wave 1
- Branch: kilo/m5-pilot

## Goal

Screens must flag behaviour that rests on a placeholder decision (fiscal, security) with a consistent notice: title « Décision provisoire », one sentence describing the placeholder behaviour, an optional « en cours de validation » tag, optional compact form (inline, one line) for tight places such as a till warning or a wizard step. Provide it as an indexed component `ProvisionalNotice` (composite over the existing Banner and Badge if possible), with story, tests and INDEX entry.

## Read first (max 5)

1. CLAUDE.md
2. docs/modules/design-system.md
3. docs/design-system/RULES.md and docs/design-system/INDEX.md
4. The Banner and Badge components in packages/design-system/src
5. docs/plans/post-mvp-checklist.md (what these notices will say)

## Owned paths (may edit)

- packages/design-system/
- docs/design-system/

## Acceptance criteria

1. `ProvisionalNotice` exported from the package, props: `title` (default via prop, strings come from the app, no hardcoded French in the DS beyond what the DS conventions allow), `children` (description), `compact?`, `tag?`; accessible (role note or status, labelled). Tokens only.
2. Story in Storybook, unit tests, INDEX.md and README entry. `pnpm --filter @kilo/design-system test`, lint and typecheck clean.

## Out of scope

- Using it in app screens (K-PLT-058/059/060).

## Escalate if

- Any change is needed outside the owned paths.

## Working rules

- Setup: `git fetch origin kilo/m5-pilot && git switch -C $(git branch --show-current) origin/kilo/m5-pilot`, confirm HEAD includes "M5 plan and post-MVP checklist", then `pnpm install --frozen-lockfile`.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply the placeholder named in `docs/plans/post-mvp-checklist.md` and say so in the report.
- Commit on your task branch with `K-<MOD>-<NNN>: <summary>` and these trailers, never push:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- PostgreSQL for tests: `sudo bash scripts/dev-postgres.sh` (or as root), then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`. Playwright: Chromium is preinstalled, never run `playwright install`, pass `--trace off`, set `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` if needed; check no stale `vite preview` runs before e2e.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
