# Task brief: K-PLT-082 Native apps can reach a plain-HTTP store server

- Module: platform · Agent: build-agent · Model: sonnet · Plan: docs/plans/m6-release.md, found in human test of the 0.6.0 dry-run release

## Problem (reported by the human on Windows)

The Windows app (Tauri) installer step shows « Le serveur ne répond pas » for a server started with `start.cmd` at `http://localhost:3000` (or a LAN IP). Cause: `apps/desktop/src-tauri/tauri.conf.json` CSP `connect-src 'self' ipc: http://ipc.localhost https:` blocks every `http:` URL. The pilot server is plain HTTP on the store LAN (install guide), so installer, pairing and sync can never work in the Windows app. e2e runs in a browser without this CSP, so it was not caught. Android (Capacitor default `androidScheme: 'https'`: mixed content blocked, cleartext disabled) and iOS (ATS blocks http) have the same class of problem.

## Owned paths (exceptions granted by the orchestrator)

- apps/desktop/src-tauri/tauri.conf.json (CSP only), apps/desktop/capacitor.config.ts, .github/workflows/, scripts/, docs/harness/CI.md, docs/pilot/install.md (only if a sentence is wrong)

## Acceptance criteria

1. Tauri CSP `connect-src` also allows `http:` (keep everything else as is; no `unsafe-eval`, no wildcard elsewhere).
2. Android: Capacitor config lets the app call `http://` servers: `server.androidScheme: 'http'` (origin `http://localhost`, already in the server CORS list and a secure context for WebCrypto) and `server.cleartext: true`. Confirm in the report that the resulting origin is in `apps/server/src/cors.ts`'s allowed list (read only).
3. iOS: the CI iOS job, after `cap add ios`/`cap sync ios`, sets `NSAppTransportSecurity` → `NSAllowsArbitraryLoads` = true and `NSAllowsLocalNetworking` = true in `ios/App/App/Info.plist` (PlistBuddy, idempotent: Add or Set).
4. A node:test in `scripts/` (run by the existing `node --test scripts/*.test.mjs` CI step) fails if the Tauri CSP `connect-src` lacks `http:`, if capacitor.config.ts lacks `cleartext: true` / `androidScheme: 'http'`, or if ci.yml no longer sets the iOS ATS keys. Show that reverting criterion 1 makes it fail.
5. `node --test scripts/*.test.mjs`, `node scripts/check-workflows.mjs`, `pnpm lint`, `pnpm -r typecheck`, `pnpm exec prettier --check .`, `pnpm --filter @kilo/desktop test` green. Security note: plain HTTP on the LAN is the existing pilot decision; say in the report it is listed by the orchestrator as a deferred security item (do not block).

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, HEAD must include "changelog M6-3 note", then `pnpm install --frozen-lockfile`.
- No new dependency. No edit outside the owned paths.
- Commit with `K-PLT-082: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push, never tag.
- Never write files outside your worktree.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
