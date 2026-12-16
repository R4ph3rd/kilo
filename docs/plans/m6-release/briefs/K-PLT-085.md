# Task brief: K-PLT-085 iOS ATS keys, firewall note, LAN http docs

- Module: platform · Agent: build-agent · Model: haiku · Closes: round 3 F2, F4, F5

## Owned paths

- .github/workflows/, scripts/, docs/pilot/install.md, docs/pilot/runbook.md

## Acceptance criteria

1. F2: the iOS CI step sets only `NSAppTransportSecurity:NSAllowsArbitraryLoads` = true (remove `NSAllowsLocalNetworking`, which makes iOS ignore it); it stays idempotent; afterwards it prints the ATS dict (`/usr/libexec/PlistBuddy -c 'Print :NSAppTransportSecurity'`) and fails if `NSAllowsArbitraryLoads` is not true.
2. F5: `scripts/native-http.test.mjs` checks the PlistBuddy command lines (not just words anywhere, ignore comment lines) and that `NSAllowsLocalNetworking` is not set.
3. F4 and the decision: install.md says Windows asks to allow `node.exe` through the firewall on first start, choose « Réseaux privés »; tills on other machines use the LAN address printed by the server (the localhost line is for the server's own machine); plain http on the store network is a « Décision provisoire (M6-6) » for trusted networks only, HTTPS via reverse proxy (§11) recommended. Fix any sentence saying HTTPS is mandatory for other tills. Runbook §11 « Limites connues » gets the same M6-6 line.
4. `node --test scripts/*.test.mjs`, `node scripts/check-workflows.mjs`, `pnpm lint`, `pnpm exec prettier --check .` green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, HEAD must include "M6 review round 3 fix briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, your module doc, and the named findings in `docs/reviews/m6-release-round-3.md`.
- Provisional security decision (orchestrator, under the human rule of 2026-12-16 that security questions do not block and get a placeholder plus a UI hint): **option A**. Tills may pair and sync over plain `http://` to a server on the store LAN (private, link-local or `.local` addresses). Public `http://` stays refused. Checklist item M6-6.
- No new dependency. No edit outside the owned paths.
- Commit with `K-PLT-085: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push, never tag.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails, then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test` and `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
