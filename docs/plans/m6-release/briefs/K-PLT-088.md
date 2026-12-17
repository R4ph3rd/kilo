# Task brief: K-PLT-088 Installer refuses public http, insecure message

- Module: platform · Agent: frontend-builder · Model: sonnet · Closes: round 4 F1, F6, F2 (message)

## Owned paths

- apps/desktop/src/ (not `features/labels/`, another task works there)

## Acceptance criteria

1. F1: the installer refuses, at the address step and before any request, an address that `assertSecureServerUrl` (from `@kilo/db`) refuses; the installer API client (`features/installer/api.ts`) also calls it before every request as a second guard. A clear French message says why (https, or http on the store network). Tests: `http://kilo.example:3000` → refused, no fetch made (spy); `http://10.1.2.3:3000`, `http://localhost:3000`, `https://kilo.example` → accepted. Show that removing the guard makes a test fail.
2. F6: `http://localhost.:3000` (trailing dot) and other loopback spellings do not show the M6-6 notice. Test.
3. F2: `settings.sync.pair.error.insecure` and the installer message list the allowed cases in plain French (adresse privée du réseau du magasin, nom en `.local` ou nom court sans point).
4. `pnpm --filter @kilo/desktop test`, typecheck, eslint, prettier green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, HEAD must include "round 4 fix briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, your module doc and the named findings in `docs/reviews/m6-release-round-4.md`.
- M6-6 rule (orchestrator decision, unchanged): http allowed only to LAN hosts as defined by `isLanHost` in `@kilo/db` (localhost/loopback, private IPv4, 169.254/16, IPv6 ULA and link-local, `.local` names and dotless names); public http refused everywhere secrets or tokens are sent.
- No new dependency. No edit outside the owned paths.
- Commit with `K-PLT-088: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push.
- PostgreSQL if needed: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails.
- Never write files outside your worktree.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
