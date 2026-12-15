# M2 checkout: test report

Round 2 run: branch `kilo/m2-checkout` at merge 23e7a4b (K-PLT-032), after every round 1 fix. Local container, PostgreSQL 16 with `KILO_TEST_DATABASE_URL` set.

| Suite | Command | Result |
| --- | --- | --- |
| Typecheck | `pnpm -r typecheck` | exit 0 |
| Lint | `pnpm lint` | exit 0 |
| Format | `pnpm exec prettier --check .` | exit 0 |
| Build (all packages, server included) | `pnpm build` | exit 0 |
| core | `pnpm -r test` | 270 passed |
| design-system | `pnpm -r test` | 330 passed |
| db | `pnpm -r test` | 269 passed, 1 skipped |
| server (memory and PostgreSQL) | `pnpm -r test` | 185 passed |
| desktop | `pnpm -r test` | 174 passed |
| Python analytics | `cd analytics && uv run pytest -q` | 129 passed |
| e2e (Playwright, Chromium) | `pnpm e2e --trace off` | 14 passed |

M2 acceptance (`apps/desktop/e2e/m2-acceptance.spec.ts`): 34 fixture tickets and 4 refunds replayed through the UI, Z gap 0; 4 h offline under `page.clock`, every event delivered once; add-line p50 2.6 ms, p95 6.8 ms, max 12.0 ms (budget 300 ms); validation 147 ms after the last scan (budget 3 s).

CI now builds the server in the `checks` job (K-PLT-031).

Notes:
- Server PostgreSQL tests need the local server running (`scripts/dev-postgres.sh`); without it they fail to connect rather than skip, when `KILO_TEST_DATABASE_URL` is set.
- Under machine load the e2e sign-in wait timed out once in round 1; K-POS-004 bounded the waits at 30 s. Not seen since.
