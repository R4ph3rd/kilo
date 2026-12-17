# Task brief: K-PLT-092 Installer refuses addresses without a scheme

- Module: platform · Agent: frontend-builder · Model: sonnet · Closes: round 5 F1 (MAJOR), F3, F5

## Owned paths

- apps/desktop/src/

## Acceptance criteria

1. F1: on the welcome screen and in `createSetupApi`'s request path, any address that `assertSecureServerUrl` refuses is refused, including addresses that do not parse as absolute URLs (`//kilo.example:3000`, `\\\\kilo.example:3000`, `kilo.example:3000`, empty). Refusing means: no fetch, a clear message (`installer.error.insecure` or an « adresse invalide » message for unparsable input). Requests are only ever made to the parsed absolute URL (never a relative path).
2. F3: a test that fails when only the screen guard is removed (e.g. spy on the API factory or assert the message appears before any API call).
3. Tests: both reproductions refused at screen and API level with a fetch spy never called; `http://10.1.2.3:3000`, `http://localhost:3000`, `https://kilo.example` still accepted. Report the mutation checks.
4. F5: fix the wrong comment at `features/labels/LabelsScreen.test.tsx:19-20` (say the 8 s matches `asyncUtilTimeout` in test/helpers).
5. `pnpm --filter @kilo/desktop test`, typecheck, eslint, prettier green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, HEAD must include "round 5 fix briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md and the named findings in `docs/reviews/m6-release-round-5.md`.
- No new dependency. No edit outside the owned paths.
- Commit with `K-PLT-092: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- Never write files outside your worktree.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
