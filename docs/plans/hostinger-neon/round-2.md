# Hostinger + Neon, follow-ups before release 0.1.1

## K-PLT-146 (backend-builder, sonnet): apps/server, packages/db/src/kilo/version.ts

1. **Hosted mode.** With `KILO_HOSTED=1`:
   - the server refuses to start in setup mode: if the database variables are missing, it exits with a clear French and English error instead of exposing `/setup/*`;
   - `/setup/*` routes are not registered at all.

   Document the variable.
2. **Admin auth throttle.** Rate-limit failed `KILO_ADMIN_TOKEN` checks on `/admin/*`, per address, reusing the bounded limiter from K-PLT-141, with a generic 401 or 429. Use a constant-time comparison if it is not already one.
3. **`pair.ts` entry guard.** Use `pathToFileURL(process.argv[1]).href` like backup.ts, so `node dist/pair.js` works on Windows. Add a test.
4. **Version 0.1.1.** Set `KILO_SOFTWARE_VERSION = '0.1.1'` in `packages/db/src/kilo/version.ts`. The root manifests are bumped by K-PLT-147; both merge together.

Run the server tests with PostgreSQL, the db tests, typecheck and lint. Commit `K-PLT-146: hosted mode, admin throttle, pair entry on Windows, version 0.1.1`.

## K-PLT-147 (build-agent, sonnet): release, manifests, guide

1. **Hostinger archive.** Add the release asset `kilo-server-<version>-hostinger.zip`: the package files at the root of the zip (no top folder), with `vendor/` and `package-lock.json`, and without `node_modules` so Hostinger installs. Build it in the release `build-server` job, list it in `SHA256SUMS`, and check it in the smoke step: unzip, `npm ci --omit=dev`, start, `/health`. Update docs/harness/CI.md (asset list).
2. **Version 0.1.1** in every manifest that carries 0.1.0 (follow K-PLT-134). Add `## [0.1.1] - 2026-12-27 - Hébergement Hostinger + Neon` to CHANGELOG with final French bullets, no placeholder words:
   - the server package installs with npm;
   - the Hostinger archive;
   - the guide;
   - hosted mode `KILO_HOSTED`;
   - the admin throttle;
   - `pair` on Windows.
3. **Guide `docs/pilot/hosting-hostinger-neon.md`.**
   - Use the new `-hostinger.zip` (no re-zipping).
   - Add `KILO_HOSTED=1` to the variables.
   - Mention that `/admin/` stays reachable and is protected by the token and throttle.
   - Explain the Neon CU-hours: a till syncing all day keeps the compute awake; 100 CU-hours at 0.25 CU is about 13 h a day.
   - Point to checklist row M9-22.

Run `node --test scripts/*.test.mjs` (with PostgreSQL), lint and prettier. Commit `K-PLT-147: Hostinger archive, version 0.1.1, guide update`.
