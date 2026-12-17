# Task brief: K-PLT-102 « Kilo Serveur » window UI

- Module: platform · Agent: frontend-builder · Model: sonnet · Wave 2 · Item 20

## Owned paths

- apps/server-launcher/ except src-tauri/src/ (Rust is K-PLT-101's, done): src/, index.html, package.json, a vite config, tsconfig, tests, README, and in src-tauri/tauri.conf.json only the `build` section (`frontendDist`, `beforeBuildCommand`, `devUrl`). pnpm-lock.yaml for workspace links only. Root eslint/tsconfig includes if the new package needs them (tell build-agent in the report if you cannot).

## Input

K-PLT-101 (merged), read apps/server-launcher/README.md. Commands via `window.__TAURI__.core.invoke`: `start_server({port?})`, `stop_server()`, `server_state()` → `{running, lastStatus, lastError, exitCode, stderrTail: string[]}`. Events via `window.__TAURI__.event.listen`: `kilo://status` (K-PLT-100 payload: `{"type":"status","version","state":"setup"|"running","port","localUrl","lanUrls":[…],"otherAddresses":[…],"setupToken":string|null,"configPath"}` or `{"type":"error","message","code"}`), `kilo://exit` `{code}`. Window close is not intercepted by Rust.

## Acceptance criteria

1. Replace the placeholder page with a small React + TypeScript app built by Vite, using `@kilo/design-system` components and tokens (workspace package, same React/Vite versions as apps/desktop: no new external dependency; lockfile change limited to workspace links). Tauri `build.frontendDist` points to the built output, `beforeBuildCommand` builds it.
2. French UI, minimal, one window (520×640): title « Kilo Serveur » and version; state badge (Arrêté / Démarrage / Installation à terminer / En service / Erreur); start/stop button; port field (default 3000, only editable while stopped).
3. When running: « Adresse à saisir dans l'app Kilo » = first `lanUrls` entry (fallback `localUrl`), each address with a copy button; `otherAddresses` listed with « (https requis) ». In `setup` state: the setup token with show/hide and copy, and the 3 steps to follow in the Kilo app installer (open Kilo, choose « Installer le serveur », paste address and token). In `running` state the token is hidden (null).
4. PostgreSQL prerequisite: a short line with the official download link (opened in the system browser; if opening links needs a Tauri plugin, show the URL as copyable text instead, no new dependency) and the `error` messages mapped to plain French (`EADDRINUSE` → port occupé, database errors → PostgreSQL introuvable…), with the last stderr lines in a collapsible « Détails ».
5. Closing the window while running asks for confirmation (« Arrêter le serveur et quitter ? »).
6. Vitest tests with a mocked `window.__TAURI__` (start, status event to setup then running, copy, error mapping, close confirmation). `pnpm --filter @kilo/server-launcher test`, typecheck, lint, and `vite build` pass. The UI also works in a plain browser with a mock (dev mode) so it can be screenshotted: save screenshots of setup and running states at 520×640 under your worktree `apps/server-launcher/test-results/` (git-ignored) and list them.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "Merge K-PLT-101", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens (new in K-DSY-019: `ActionFeedback {message, tone, duration=2500, triggerKey, onDismiss, overlay}`, exported `QrCode {value,size,label}`, `SearchField fullWidth`, `TicketLine quantity?: string`, TicketPanel « 1 ligne », `DiscountDialog presets?: {id,label,mode,value:string}[]` with `onConfirm(preset?)`, icons `trend-down` and `settings`). A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green: you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-102: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
