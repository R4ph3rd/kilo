# Task brief: K-PLT-083 LAN servers over http, banner addresses

- Module: platform · Agent: backend-builder · Model: sonnet · Closes: round 3 F1 (rule part), F3

## Owned paths

- packages/db/src/sync/, apps/server/src/ (banner), docs/modules/platform.md

## Acceptance criteria

1. `assertSecureServerUrl` accepts https, and http to: `localhost`, `127.0.0.0/8`, `::1`, private IPv4 (10/8, 172.16/12, 192.168/16), link-local 169.254/16, IPv6 ULA fc00::/7 and link-local fe80::/10, and hostnames ending in `.local` or without a dot. It still refuses http to public IPs and public domain names, and non-http(s) schemes. The error message names the rule. Export a small `isLanHost(hostname)` helper (pure, tested) so the app can show a hint. Table-driven tests incl. edge cases (172.15.x refused, 172.31.x accepted, 100.64/10 decide and document, `[fd00::1]` brackets).
2. F3: the setup banner (`setup-banner.ts`/`main.ts`) prints `http://localhost:<port>` first, labelled for « ce poste », then the LAN addresses, private ranges first, each on its own line, with a line saying to use the address of the store network for other tills. Tests updated.
3. `pnpm --filter @kilo/db test`, `pnpm --filter @kilo/server test` (with PostgreSQL), typecheck, lint, prettier green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, HEAD must include "M6 review round 3 fix briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, your module doc, and the named findings in `docs/reviews/m6-release-round-3.md`.
- Provisional security decision (orchestrator, under the human rule of 2026-12-16 that security questions do not block and get a placeholder plus a UI hint): **option A**. Tills may pair and sync over plain `http://` to a server on the store LAN (private, link-local or `.local` addresses). Public `http://` stays refused. Checklist item M6-6.
- No new dependency. No edit outside the owned paths.
- Commit with `K-PLT-083: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push, never tag.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails, then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test` and `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
