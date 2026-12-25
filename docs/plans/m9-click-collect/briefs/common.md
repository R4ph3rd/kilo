# Common rules for every M9 task

- Read CLAUDE.md, docs/plans/m9-click-collect.md (decisions D1 to D10) and your brief. UI tasks also read docs/modules/design-system.md, docs/design-system/RULES.md and docs/design-system/INDEX.md.
- Setup: `git fetch origin kilo/m9-click-collect && git switch -C $(git branch --show-current) origin/kilo/m9-click-collect`; HEAD must include the commit that added your brief. Then `pnpm install --frozen-lockfile` (and `uv sync` in analytics for Python).
- Edit only your owned paths. No new dependency in any package.json or pyproject. Money in integer micro-euros, quantities in integer grams or milli-units, timestamps UTC ISO 8601, VAT in basis points. UI strings through i18n keys (fr-FR). DS components and tokens only.
- Personal data (name, phone, email, password hash) never goes into an event payload, a log line, the desktop database or a fixture with real-looking values (D1).
- PostgreSQL tests: `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`; if `pg_isready -h localhost` fails run `bash scripts/dev-postgres.sh`.
- Playwright: `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`, free ports (copy configs to /tmp/claude-0/s/018977975287/scratchpad/ if a port is busy). Never `playwright install`.
- Before committing: package tests, typecheck, `pnpm lint` from the root after your last edit (exit 0), prettier on changed files.
- Commit `<TASK-ID>: <summary>` with trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`. Add files by name, never `git add -f`, never push.
- Report with docs/harness/templates/agent-report.md: commit hash, files, tests, contracts, escalations.
