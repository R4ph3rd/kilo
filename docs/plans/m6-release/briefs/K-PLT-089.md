# Task brief: K-PLT-089 Install guide banner sample, M6-6 wording

- Module: platform · Agent: build-agent · Model: haiku · Closes: round 4 F2 (docs), F4

## Owned paths

- docs/pilot/install.md, docs/pilot/runbook.md, CHANGELOG.md

## Acceptance criteria

1. F4: install.md §5 sample banner matches `apps/server/src/setup-banner.ts` output (read it and its tests in `apps/server/src/cli-config.test.ts`): `http://localhost:<port>` first for « ce poste », then LAN addresses, then the line about the store network, then the token.
2. F2: install.md §11, runbook §11 and §14, and the CHANGELOG 0.0.1 M6-6 line list exactly the accepted http hosts: adresse privée (10.x, 172.16 à 172.31.x, 192.168.x), 169.254.x, IPv6 locale (fc00::/7, fe80::/10), nom en `.local`, nom court sans point, et localhost; public http refused everywhere, including the installer.
3. `pnpm exec prettier --check .` green; `node scripts/release-notes.mjs 0.0.1` exits 0.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, HEAD must include "round 4 fix briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, your module doc and the named findings in `docs/reviews/m6-release-round-4.md`.
- M6-6 rule (orchestrator decision, unchanged): http allowed only to LAN hosts as defined by `isLanHost` in `@kilo/db` (localhost/loopback, private IPv4, 169.254/16, IPv6 ULA and link-local, `.local` names and dotless names); public http refused everywhere secrets or tokens are sent.
- No new dependency. No edit outside the owned paths.
- Commit with `K-PLT-089: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push.
- PostgreSQL if needed: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails.
- Never write files outside your worktree.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
