# Task brief: K-PLT-091 Banner lists only usable LAN addresses

- Module: platform · Agent: backend-builder · Model: haiku · Closes: round 4 F5

## Owned paths

- apps/server/src/setup-banner.ts, apps/server/src/cli-config.test.ts, docs/modules/platform.md

## Acceptance criteria

1. The setup banner lists, after the localhost line, only addresses for which `isLanHost` (from `@kilo/db`) is true; any other non-internal address is listed under a separate line saying it needs https. Tests updated (private kept, public moved, none → no LAN lines).
2. `pnpm --filter @kilo/server test` (with PostgreSQL), typecheck, eslint, prettier green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, HEAD must include "round 4 fix briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, your module doc and the named findings in `docs/reviews/m6-release-round-4.md`.
- M6-6 rule (orchestrator decision, unchanged): http allowed only to LAN hosts as defined by `isLanHost` in `@kilo/db` (localhost/loopback, private IPv4, 169.254/16, IPv6 ULA and link-local, `.local` names and dotless names); public http refused everywhere secrets or tokens are sent.
- No new dependency. No edit outside the owned paths.
- Commit with `K-PLT-091: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push.
- PostgreSQL if needed: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails.
- Never write files outside your worktree.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
