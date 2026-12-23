# Task brief: K-PLT-120 CI, release and root wiring for the store site

- Module: platform (CI) · Agent: build-agent · Model: sonnet · Wave 2 · Decisions D1, D4, D8 · Depends on K-PLT-117, K-PLT-119 (merged)

## Owned paths

- `.github/workflows/`, root configs (`eslint.config.js`, root `package.json` scripts, `.gitignore`, prettier config), `scripts/`, package manifests' scripts (`apps/*/package.json` script lines only, no new dependency), `docs/harness/CI.md`. Not app sources: a code failure is reported, not fixed.

## Acceptance criteria

1. **Lint**: `eslint.config.js` applies the design-system rule block (the one with `files: ['apps/desktop/src/**/*.{ts,tsx}', 'apps/server-launcher/src/**/*.{ts,tsx}']`) to `apps/store/src/**/*.{ts,tsx}` too. `pnpm lint` passes. If it reports store code violations, list them in the report and stop that item; the orchestrator routes them to frontend-builder.
2. **Root scripts**: `pnpm e2e` runs the desktop e2e and the store e2e (`@kilo/store e2e`). `pnpm test` and `pnpm typecheck` already recurse, so check that they include `@kilo/store`.
3. **ci.yml**:
   - The e2e job installs Playwright once and runs both suites; upload store reports on failure.
   - `build-web` (D1) builds the store (`pnpm --filter @kilo/store build`) and Storybook, and places Storybook under the store dist at `storybook/`. Use the existing desktop `build:storybook` script or the design-system's own one, whichever produces `/storybook/` today. The `kilo-web` artifact is now the store dist (`index.html` with `config.json` and `storybook/`).
   - The desktop full web build stays only what the desktop e2e needs (its `shell.spec.ts` storybook test). If moving Storybook breaks that test, adapt the desktop webServer build in config or scripts, not the spec. If the spec itself must change, report it.
   - The Capacitor Android and iOS jobs keep wrapping the desktop build (`build:web`), unchanged.
   - The Windows desktop build is unchanged.
   - The server build (`pnpm --filter @kilo/server package`, in ci.yml and in release.yml `build-server`) first builds the store, so the packaged server contains `store/` (K-PLT-117 copies `apps/store/dist` when built). Add a check that `store/index.html` is in the server archive.
   - Kilo Serveur (server-launcher) resources then include it: verify `scripts/prepare-launcher-resources.mjs` copies the whole packaged server.
4. **release.yml**:
   - `kilo-<v>-web.zip` is now the storefront zip, with Storybook in `storybook/`. The check `test -f dl/kilo-web/index.html` stays, plus a check on `config.json`.
   - The release body text describes the web zip as « Boutique en ligne (click & collect, à héberger ou servie par le serveur Kilo à /boutique/) ».
   - The server smoke job (Ubuntu and Windows) also requests `GET /boutique/` and `GET /v1/public/storefront`. On a fresh server with no store data, document and assert the expected status: 404 `store_not_found` is acceptable.
5. **Docs**: update `docs/harness/CI.md` (what the web artifact is now, the store e2e). Prettier-check the workflow files.
6. **Verification**:
   - Run locally: `pnpm lint`, `pnpm typecheck`, `pnpm --filter @kilo/store build`, `pnpm --filter @kilo/server package` (then list `store/` in the output), `pnpm e2e --trace off` on free ports (port 4173 may be held: use config copies outside the repo if needed, `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`), and `pnpm exec prettier --check .`.
   - Workflow YAML must parse: `node -e` with the yaml lib already in the tree, or `python3 -c 'import yaml'`.
   - Do not dispatch workflows. The orchestrator does.

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`, HEAD must include "M8: brief K-PLT-120", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md, docs/harness/CI.md, docs/harness/GIT-FLOW.md.
- No new dependency. No edit outside the owned paths.
- Commit with `K-PLT-120: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`. Never push. Add files by name.
- Never write files outside your worktree.

## Report

Use the format in docs/harness/templates/agent-report.md, with the commit hash, the exact commands run and their results, and any code failures for other owners.
