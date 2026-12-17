# Task brief: K-PLT-093 Install guide banner variants, module doc path

- Module: platform · Agent: build-agent · Model: haiku · Closes: round 5 F2, F4

## Owned paths (exception for docs/modules/platform.md granted by the orchestrator, one line)

- docs/pilot/install.md, docs/modules/platform.md (the isLanHost path line only)

## Acceptance criteria

1. F2: install.md §5 shows the banner's « Other addresses of this computer (https required, plain http is refused) » block with an example `(https requis)` line, and says what the banner prints when no LAN address is found (only localhost), matching `apps/server/src/setup-banner.ts` and its tests in `apps/server/src/cli-config.test.ts`.
2. F4: `docs/modules/platform.md` around line 105 names `packages/core/src/network/lan-host.ts` (`@kilo/core`, re-exported by `@kilo/db`).
3. `pnpm exec prettier --check docs` green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, HEAD must include "round 5 fix briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md and the named findings in `docs/reviews/m6-release-round-5.md`.
- No new dependency. No edit outside the owned paths.
- Commit with `K-PLT-093: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- Never write files outside your worktree.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
