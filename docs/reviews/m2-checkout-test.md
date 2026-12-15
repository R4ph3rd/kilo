# M2 checkout: test report

Branch `kilo/m2-checkout`, run on merge 1dfff03 (K-POS-007), before the docs-only status commit a22577c. Local container, PostgreSQL 16 with `KILO_TEST_DATABASE_URL` set.

| Suite | Command | Result |
| --- | --- | --- |
| Typecheck | `pnpm -r typecheck` | exit 0 |
| Lint | `pnpm lint` | exit 0 |
| Format | `pnpm exec prettier --check .` | exit 0 |
| core | `pnpm -r test` | 260 passed |
| design-system | `pnpm -r test` | 325 passed |
| db | `pnpm -r test` | 247 passed, 1 skipped |
| server (memory and PostgreSQL) | `pnpm -r test` | 185 passed |
| desktop | `pnpm -r test` | 156 passed |
| Python analytics | `cd analytics && uv run pytest -q` | 129 passed |
| e2e (Playwright, Chromium) | `pnpm e2e --trace off` | 14 passed |

M2 acceptance (`apps/desktop/e2e/m2-acceptance.spec.ts`): 34 fixture tickets and 4 refunds replayed through the UI, Z gap 0; 4 h offline under `page.clock`, every event delivered once; add-line p95 3.8 to 14.7 ms (budget 300 ms), validation 138 to 198 ms (budget 3 s).

Known flake: under machine load the e2e sign-in wait once timed out (10 failures, green on rerun). K-POS-004 raised the bounded waits in `signInAsManager`; not reproduced since.
