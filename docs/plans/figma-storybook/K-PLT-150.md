# K-PLT-150 Storybook served by the server at /storybook/

- Owner: backend-builder · sonnet · Paths: `apps/server/` (src, scripts/package.mjs and its tests), `scripts/package-server.test.mjs`, `docs/modules/platform.md`, `docs/pilot/hosting.md`, `docs/pilot/hosting-hostinger-neon.md`, `deploy/` (Dockerfile only if needed). The orchestrator grants these paths for this task.

1. **Serve Storybook.** The server serves the static Storybook build (`packages/design-system/storybook-static` or wherever `build-storybook` writes it; check `scripts/build-storybook.mjs`, base `/storybook/`) at `/storybook/`, the same way as `/boutique/`:
   - same static options, caching and security headers;
   - a `KILO_STORYBOOK_DIR` override, like `KILO_STORE_DIR`.
   - When the build is absent, `/storybook/` answers 404 without error.
   - It must not interfere with the API routes, the CSP and CORS of the store, or the hosted mode.
   - Check whether Storybook needs a looser CSP than the store (inline scripts, iframe `iframe.html`). If so, scope the relaxed CSP to `/storybook/*` only, and document it.
2. **Package it.** `apps/server/scripts/package.mjs` copies the Storybook build into the package (`storybook/`), as it does for the store, when it exists. The Hostinger zip, the Dockerfile build and the release `build-server` job build it first. Check `.github/workflows/release.yml` and `deploy/Dockerfile`; editing release.yml is granted for adding the build step only.
3. **Tests.**
   - Route tests: index, an asset, `iframe.html`, 404 when absent, headers.
   - The package test checks that `storybook/index.html` is present when built.
   - The release smoke test (`scripts/smoke-server.mjs`) requires `GET /storybook/` to answer 200 `text/html`.
4. **Docs.** Add a line in the hosting guides: « Design system : https://<domaine>/storybook/ ». Note that it is public. Mark it « Décision provisoire »: Storybook is public on the hosted server, and a `KILO_STORYBOOK=0` switch hides it. Implement that switch.
5. **Checks.** Run the server tests with PostgreSQL, `node --test scripts/*.test.mjs` with PostgreSQL, typecheck, `pnpm lint` and prettier.

Commit `K-PLT-150: Storybook served at /storybook/` with the usual trailers. Never push. Report back.
