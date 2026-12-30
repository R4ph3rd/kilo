# Review: figma-storybook, round 5

- Reviewer: reviewer (opus)
- Branch: `kilo/figma-storybook` against the round-4 review commit `03de7f3` (3 commits), base `origin/main`
- Commit reviewed: d0ed393 (« Figma + Storybook: post-MVP checklist rows », on top of « Merge K-PLT-164 »)
- Scope: short round, limited to `apps/server/src/database-startup.ts`, its tests, `docs/modules/platform.md:68` and the new rows of the post-MVP checklist
- Date: 2026-12-30

## Verdict

APPROVE

Round-4 F1 is closed. The address is now shown only when `pg` connects to the same place after everything up to the last `@` is removed, so a cut password can no longer be shown as the host. My two fuzz scripts, the acceptance command, the server suite and GitHub CI on d0ed393 all pass. The one case left (FS-4) cannot be decided from the URL text. It needs two user mistakes at once, and it is logged as an open security row, which I find acceptable.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm --filter @kilo/server build` | pass | the probes below use this `dist/` |
| round-4 fuzz script (`fuzz.mjs`), 2 × 200 000 random URLs against `dist/database-startup.js` | pass | 0 leaks (round 4: 21) |
| new fuzz script (`fuzz2.mjs`), 300 000 URLs with mixed letters and symbols, 15 % without `@host` | pass with the FS-4 limit | 162 968 lines name an address. Every one is the real host when the URL has a host. All 3 126 mismatches are FS-4 cases (no `@host`, and an `@` in the password) |
| acceptance command: `KILO_CONFIG=/nonexistent.json PORT=0 KILO_DATABASE_URL='postgres://kilo:Pa@ss w/rd@localhost/kilo' node dist/main.js` | pass | `Le serveur ne démarre pas : serveur de base de données injoignable (code ENOTFOUND). Vérifiez KILO_DATABASE_URL.` Exit 1, and no `ss w` (round 4: `à ss w:5432`) |
| `pnpm --filter @kilo/server exec vitest run src/database-startup.test.ts` | pass | 19/19 |
| `pnpm --filter @kilo/server test` (both PostgreSQL variables set) | pass | 601 passed, 2 skipped (588 + 13 new cases, same 2 skips) |
| `pnpm lint`, `pnpm --filter @kilo/server typecheck`, `prettier --check apps/server docs` | pass | |
| GitHub CI run 52673832986 on d0ed393 (HEAD) | pass | `checks`, `deploy-kit` and `e2e` green, « Figma files are up to date » = success (checked with `gh api`, completed at 04:07 UTC). Run 52673436883 on 03de7f3 was cancelled when d0ed393 was pushed |

## Round-4 findings

| Round 4 | Status | Evidence |
| --- | --- | --- |
| F1 [MAJOR] password fragment shown as the host | closed | `database-startup.ts:31-42`. Both URLs from the review are in the test (`database-startup.test.ts`, « never quotes the password of »), with a check on every 3-character window. A seeded fuzz test also asserts that more than 400 of 4 000 lines still name an address, so the fix does not just hide every address. The round-4 code printed `ss w` for the first URL (shown in round 4), so the new test fails on the old code |
| F2 [NIT] « inaccessible » for every code | closed | `reason()` at `database-startup.ts:45-58`. The launcher probes give « utilisateur ou mot de passe refusé » for 28P01 and « la base de données demandée n'existe pas » for 3D000, and `code` is still in the JSON line, so the launcher diagnosis is unchanged |
| F3 [NIT] plugin address leftovers | deferred | checklist row FS-3 |
| F4 [NIT] doc ownership | deferred | checklist row FS-7 (human) |

## Review of the new code

- `address()` compares two `pg` parses, the whole URL and `scheme + text after the last @`. It assumes no parser rule of its own. That is the right design: round 4 failed because our parser and `pg`'s disagreed.
- No `@`: an address is given only for a Unix socket path. `postgres://kilo:5917`, the `@host` forgotten, no longer prints `kilo:5917` (tested).
- An `@` in the query (`?options=a@b`) gives no address. This fails closed, which is fine.
- A URL without a `scheme://` gives no address.
- If `pg` cannot parse the whole URL, `address` throws and the « Adresse invalide » line is used, as before.
- Launcher probes (`KILO_LAUNCHER=1`, local PostgreSQL) give one JSON error line each, with its code:
  - wrong password: 28P01;
  - missing database: 3D000;
  - `p@ss@127.0.0.1:1`: `127.0.0.1:1`, ECONNREFUSED;
  - `kilo:pa@ssword`: `ssword:5432`, ENOTFOUND (FS-4).
- No other file in the server changed. `package.test.ts`'s pattern `127\.0\.0\.1:1 \(code ECONNREFUSED\)` still matches the new wording.

## FS-4: is the undecidable case acceptable?

Yes, as an open security row, for these reasons:

- `postgres://kilo:pa@ssword` is the same text whether it means user `kilo`, password `pa` and host `ssword`, or a forgotten `@host` with the password `pa@ssword`. No rule on the string can tell them apart. The only fix that closes it is to never show a host, and that would lose the diagnosis for every correct URL.
- It needs two mistakes at once: the host part left out, and an unencoded `@` in the password. The guided installer writes encoded URLs (`setup.ts`), so this only comes from hand-edited settings.
- What can show is at most the part of the password after its last `@`, and only to the operator's own console or launcher.
- `pg` itself already sends that same fragment to DNS (ENOTFOUND), so the message adds no new exposure beyond the machine.

## Findings

### F1 [NIT] `platform.md:68` does not mention the FS-4 limit

- Where: `docs/modules/platform.md:68`, « `host:port` is added only when it cannot come from the password ».
- Expected: the sentence names the exception, as the comment at `database-startup.ts:24-30` does for the no-`@` case. For example: « except when the `@host` part is missing and the password contains an `@` (see the post-MVP checklist, FS-4) ».
- Owner: backend-builder. Not blocking. Add it to row FS-4, or fix it with the next server task.

## Invariants

The changes touch startup error text only. No event, till, pricing, stock or deletion path changed. Invariants 1 to 9 are not applicable. Invariant 10 is ok: the new code only reads the URL and exits.

## Boundaries

| Commit | Agent | Files | In paths |
| --- | --- | --- | --- |
| e2c5334 K-PLT-164 | backend-builder | `apps/server/src/database-startup*.ts`, `docs/modules/platform.md` | yes. `platform.md` as in earlier rounds (FS-7) |
| d0ed393 checklist rows | orchestrator | `docs/plans/post-mvp-checklist.md` | yes |

There is no new dependency.

## Follow-ups (post-MVP checklist)

Already logged as FS-1 to FS-7. Only the F1 NIT above is new, and it belongs in row FS-4.

## Probes run

- `fuzz.mjs` (round 4), and the new `fuzz2.mjs`, which checks that any address shown is the real host. Both ran against the freshly built `dist/database-startup.js`.
- `dist/main.js` in plain and launcher mode: the acceptance URL, a wrong password, a missing database, `p@ss@127.0.0.1:1` and `kilo:pa@ssword`.
- `gh api` on runs 52673832986, 52673436883 and 52670367122.
