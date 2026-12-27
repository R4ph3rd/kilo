# K-PLT-145 Server package installable by npm, Hostinger + Neon guide

- Owner: build-agent · sonnet · Paths: `apps/server/scripts/package.mjs` and its test (orchestrator grants this packaging file), `scripts/`, `docs/pilot/` (new guide), `docs/harness/CI.md`, `.github/workflows/release.yml` if the smoke test changes.
- Context: the human hosts the server on Hostinger « Node.js web app » (Business/Cloud plan: Node 18 to 24, npm/pnpm, 3 GB RAM, no PostgreSQL) with the database on Neon (managed PostgreSQL, free plan).

## Facts gathered (verify what you can, say what you could not)

- Hostinger: Websites → Add Website → Node.js app; deploy from GitHub or by uploading an archive (.zip, .tar.gz). Settings: framework (Fastify or Other), Node version, build command (may be empty), entry file (for us `dist/main.js`), environment variables (KEY=value, or a .env), redeploy after changing variables. The platform installs dependencies with the package manager on deploy, so `npm install` runs even if `node_modules` is in the archive. It runs behind a reverse proxy (so `KILO_TRUST_PROXY=1`) and provides `PORT`; the server already listens on `process.env.PORT`, host 0.0.0.0. Source: hostinger.com support « How to deploy a Node.js app », « How to add environment variables during Node.js application deployment ».
- Neon: free plan 1 GB storage per project, 100 CU-hours per month, scales to zero after 5 minutes idle (cold start on the next query), EU regions available. Connection string `postgresql://role:password@ep-xxx.<region>.aws.neon.tech/db?sslmode=require&channel_binding=require`; the `-pooler` hostname goes through PgBouncer (transaction mode). Kilo migrations take a session `pg_advisory_lock` (apps/server/src/migrate.ts) so **the direct hostname (without `-pooler`) is required**, at least for `KILO_MIGRATION_DATABASE_URL`; use direct for both for simplicity (the server pool is small).

## Deliver

1. **Packaged server survives `npm install`.** Today `apps/server/scripts/package.mjs` removes `@kilo/core` from the packaged `package.json` dependencies but keeps it in `node_modules/@kilo/core`; `npm install` prunes extraneous packages, so the server would lose `@kilo/core` and crash. Make the packaged folder correct for both cases (node_modules present, or removed then `npm install` / `npm ci` / `pnpm install` run on it):
   - e.g. put the built core in `vendor/kilo-core` and declare `"@kilo/core": "file:./vendor/kilo-core"`, and generate a `package-lock.json` in the package so `npm ci` works. Choose the most robust approach.
   - Keep the existing archives, `start.sh` / `start.cmd`, the release smoke test (`scripts/smoke-server.mjs`) and the Windows launcher working.
   - Add a test (node --test in scripts/ or in the package script tests) that:
     - builds the package;
     - copies it;
     - deletes `node_modules`;
     - runs `npm install --omit=dev` (registry access is available);
     - starts it with `KILO_DATABASE_URL` against the local test PostgreSQL;
     - checks `/health`.
     It must skip cleanly when no PostgreSQL. Also run the same with `node_modules` kept.
2. **Guide `docs/pilot/hosting-hostinger-neon.md`, in French**, plain steps for a non-developer:
   1. **Neon.** Create the account and a project in an EU region (Frankfurt), PostgreSQL 16 or 17. In the SQL editor, run the same SQL as `deploy/postgres-init/01-kilo-accounts.sh`:
      - create roles `kilo_owner` and `kilo_app` with generated passwords;
      - create database `kilo` owned by `kilo_owner`, with the grants.

      Give the exact SQL with placeholders. Explain the direct vs pooled hostname and use the direct one. Build the two connection strings with `sslmode=require`. Note scale to zero (the first request after idle takes a moment; sales at the till never wait on the server, invariant 2).
   2. **Download** `kilo-server-<version>.zip` from the GitHub release.
   3. **Hostinger, deploy the archive.** Framework Other (or Fastify), Node 22, no build command, entry file `dist/main.js`. Upload the zip (say whether the top folder must be removed: zip contents at root; give the command or the manual step).
   4. **Environment variables**, each explained, with how to generate secrets:
      - `KILO_DATABASE_URL` (kilo_app);
      - `KILO_MIGRATION_DATABASE_URL` (kilo_owner);
      - `KILO_ADMIN_TOKEN`;
      - `KILO_ORDER_TOKEN_SECRET`;
      - `KILO_TRUST_PROXY=1`;
      - `KILO_STOREFRONT_ORIGINS` (only if the shop is on another domain);
      - `KILO_STOREFRONT_STORE_ID`;
      - `KILO_PII_RETENTION_MONTHS=24`.

      Check main.ts and config for any other variable needed (for example `KILO_ALLOWED_ORIGINS`, `KILO_SOFTWARE_VERSION`).
   5. **Domain and HTTPS** through Hostinger. Check `/health`, then open `/boutique/`.
   6. **Pair a till without SSH:** the admin route `POST /admin/pairing-codes` with the admin token (curl example, and say where to run it). Give the SSH alternative too.
   7. **Backups.** Neon's own restore window on the free plan is short; run `node dist/backup.js` over SSH, or from the shop computer with the server package and the owner URL. Check how backup.js reads its database URL and give a working command. Keep the copy off site.
   8. **Update to a new version:** upload the new zip, redeploy. Migrations run at start.
   9. **Limits and caveats**, each marked « Décision provisoire » with the post-MVP rows:
      - this path is not tested end to end on Hostinger;
      - Neon free storage of 1 GB;
      - GDPR: data hosted at Neon (EU region), so a subprocessor to declare (add checklist row text in your report, the orchestrator adds it);
      - the daily purge runs only while the app runs.
   10. **Troubleshooting:** the logs in hPanel, `PostgreSQL ready, migrations applied`, SSL errors, a wrong hostname (pooler), the « setup mode » warning meaning variables are missing.
3. Link the guide from `docs/pilot/hosting.md` (one line at the top: « Hébergement mutualisé Hostinger + Neon : voir hosting-hostinger-neon.md »).
4. Run `pnpm lint`, prettier, `node --test scripts/*.test.mjs`, the new package test, and `pnpm --filter @kilo/server test` if you touched anything it covers.

Commit `K-PLT-145: npm-installable server package, Hostinger + Neon guide` with the trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`. Never push. Report what you verified and what remains unverified.
