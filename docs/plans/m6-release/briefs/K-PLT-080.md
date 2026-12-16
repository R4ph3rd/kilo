# Task brief: K-PLT-080 À propos uses KeyValueList, build instant

- Module: platform · Agent: frontend-builder · Model: sonnet · Plan: docs/plans/m6-release.md, review round 1 fixes · Closes: F5 (app part), N3 build date end to end

## Owned paths (exception granted by the orchestrator)

- apps/desktop/src/, apps/desktop/vite.config.ts (build info only)

## Acceptance criteria

1. F5: `AboutPanel.tsx` renders its details with the indexed `KeyValueList` from `@kilo/design-system` (K-DSY-018, merged); no raw `dl`/`dt`/`dd` left in the panel. Tests updated (labels and values still found).
2. N3: `vite.config.ts` injects the full ISO instant (`new Date().toISOString()`) as the build date, comment updated; the panel shows it as the Europe/Paris day (already supported by K-PLT-078).
3. `pnpm --filter @kilo/desktop test`, typecheck, lint, prettier, `pnpm --filter @kilo/desktop build` green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, confirm HEAD includes "Merge K-PLT-078", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md, finding F5 in docs/reviews/m6-release-round-1.md.
- No new dependency. No edit outside the owned paths.
- Commit on your task branch with `K-PLT-080: <summary>` and these trailers, never push:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- Never write files outside your worktree. Do not try to delete files outside it.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
