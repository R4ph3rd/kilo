# Task brief: K-PLT-066 CORS on the Kilo server

- Module: platform
- Agent: backend-builder
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, added during the build
- Branch: kilo/m5-pilot

## Goal

The end-to-end tests (K-PLT-061b) found that `apps/server` sends no CORS headers. The app runs in a browser page (web build at its own origin), a Tauri webview (`tauri://localhost` or `http://tauri.localhost`) or a Capacitor webview (`capacitor://localhost`, `https://localhost`, `http://localhost`), and calls the server with `fetch` (sync, pairing, `/setup/*`, archives, audit). Without CORS every one of these calls is blocked by the webview: a real register cannot pair or sync. The e2e currently works around it in `apps/desktop/e2e/server.ts` (`exposeServer` adds CORS headers to forwarded answers). Fix the server and remove the workaround so the e2e proves it.

## Read first (max 5)

1. CLAUDE.md
2. apps/server/src/app.ts (routes, auth headers: `Authorization`, `X-Kilo-Setup-Token`, any other custom header the clients send), setup.ts
3. packages/db/src/sync/transport.ts and apps/desktop/src/features/installer/api.ts (headers and methods the clients use)
4. apps/desktop/e2e/server.ts (`exposeServer`) and m5-acceptance.spec.ts
5. apps/server/README.md, docs/modules/platform.md, docs/pilot/install.md

## Owned paths (may edit)

- apps/server/
- apps/desktop/e2e/server.ts (exception granted by this plan: only to remove the CORS header injection; requests may still be forwarded if the test needs the page origin, but the answer must come from the server unchanged)
- docs/modules/platform.md, docs/pilot/install.md (one paragraph)

## Acceptance criteria

1. No new dependency (do not add @fastify/cors unless you escalate; a small `onRequest`/`onSend` hook is enough). Preflight `OPTIONS` on every route answers 204 with `Access-Control-Allow-Origin` (the request origin when allowed, never `*` together with credentials), `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers` covering every header the clients send (at least `authorization`, `content-type`, `x-kilo-setup-token`), `Access-Control-Max-Age`, `Vary: Origin`; actual responses (including errors 4xx/5xx and 429 with `Retry-After`, exposed via `Access-Control-Expose-Headers`) carry the same origin header.
2. Allowed origins: by default the app shells (`tauri://localhost`, `http://tauri.localhost`, `https://tauri.localhost`, `capacitor://localhost`, `http://localhost`, `https://localhost`, and `http://localhost:<any port>`/`http://127.0.0.1:<any port>` for the web build served locally), plus `KILO_ALLOWED_ORIGINS` (comma-separated, env or `kilo-server.json` `allowedOrigins`), `*` allowed only explicitly. Auth stays bearer-token only (no cookies), so CORS does not weaken it; say so in the README.
3. A disallowed origin gets no CORS headers (the browser blocks it) and the request is otherwise unchanged; same-origin and no-Origin requests (CLIs, curl) unaffected.
4. Tests: unit tests in apps/server for preflight, allowed and disallowed origins, error responses, 429 exposure, env and config file. The e2e `m5-acceptance.spec.ts` passes with the header injection removed from `exposeServer` (run `pnpm --filter @kilo/desktop e2e -- --trace off e2e/m5-acceptance.spec.ts` with the PostgreSQL env as in docs/harness/CI.md). Server test, typecheck, lint, prettier green.

## Escalate if

- A client sends a header or method you cannot allow safely.

## Working rules

- Setup: `git fetch origin kilo/m5-pilot && git switch -C $(git branch --show-current) origin/kilo/m5-pilot`, confirm HEAD includes "M5 plan and post-MVP checklist", then `pnpm install --frozen-lockfile`.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply the placeholder named in `docs/plans/post-mvp-checklist.md` and say so in the report.
- Commit on your task branch with `K-<MOD>-<NNN>: <summary>` and these trailers, never push:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- PostgreSQL for tests: `sudo bash scripts/dev-postgres.sh` (or as root), then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`. Playwright: Chromium is preinstalled, never run `playwright install`, pass `--trace off`, set `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` if needed; check no stale `vite preview` runs before e2e.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
