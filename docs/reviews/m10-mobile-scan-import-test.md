# Test report: m10-mobile-scan-import

- Date: 2026-12-30
- Branch: claude/laughing-maxwell-ba0ilt, commit beb3fb9, base main 49da328
- Machine: the cloud session (4 cores), nothing else running, PostgreSQL 16 local

## Stages

| Stage | Result | Detail |
| --- | --- | --- |
| Timed tests alone (`audit`, `year-perf`) | pass | 22/22; audit of a simulated month 2325 ms (budget 5 s) |
| `prettier --check .`, lint, typecheck | pass | |
| core | pass | 894 |
| db | pass | 661, 1 skipped (`synthetic.test.ts`: a generated analytics file is absent) |
| design-system | pass | 732 |
| server, with PostgreSQL | pass | 547, 0 skipped |
| desktop | pass | 729 |
| store | pass | 47 |
| analytics (`uv run pytest`) | pass | 213 |
| `pnpm build` | pass | |
| scripts (`node --test`) | pass | 37 |
| desktop Playwright | pass | 47, 12 min |
| store Playwright | pass | 28 |
| `cargo check` | not run | no Rust change; `tauri.conf.json` CSP changed (K-PLT-158), checked by a script test only |
| GitHub CI on beb3fb9 | failed to start | Docker pull of the PostgreSQL image refused by public.ecr.aws (« Data limit exceeded »), rerun requested. Last complete green run: e134136 |

## Criteria without an automated test

- Real phone, real parcels, camera inside the Android and iOS shells: a fake camera in Chromium only.
- Tauri shell: worker and WebAssembly under the new CSP.
- A real GeskoPro export: synthetic files only.
- Device still on 0.1.1: simulated, not run.
- Hand scanner on Android (M10-13).

## Open items reported by the builders, not fixed

- A product sheet without a code, and moving a code to a new product, write in two commands: a retry after a partial failure can create a second product.
- `ToComplete` (opening stock, allergens) and the Stock product sheet are outside the write lock of K-RCV-019 and not tested for a double tap.
- Nothing links a lot to its receiving line: « removed but validated elsewhere » is inferred by counting.
- A duplicated supplier line in an import offers no choice.
- `SegmentedControl` has no `disabled` state.
- Without evidence, `01` followed by a wrong check digit is kept as a supplier code instead of being rejected (K-RCV-018).
- The `audit` and `year-perf` tests can exceed their budget on a loaded machine.
