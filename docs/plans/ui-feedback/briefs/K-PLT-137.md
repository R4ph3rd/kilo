# K-PLT-137 — publish a test build to GitHub Pages

Owner: build-agent (`.github/`, `scripts/`, root and app build configs). This is a toolchain change.

Human request (2026-12-25): « The website should be deployed on GitHub pages for now so that I can easily check and test it. » This is a temporary test deployment, not a release.

Target URL: `https://r4ph3rd.github.io/kilo/`. The repository is public.

Contents:
- `/` holds the Kilo app (apps/desktop web build) in simulator mode (`VITE_KILO_SIM=1`). It runs from static hosting with no hardware and no server. A tester can install a trial store, sell, receive, use Gestion and the Registre, and so on.
- `/storybook/` holds the design-system Storybook.
- `/store/` holds the storefront (apps/store), only if it works as a static page without a server. If not, leave it out and say why in the report.

Acceptance:
1. New workflow `.github/workflows/pages.yml`:
   - Triggers: `push` on `kilo/ui-feedback`, `claude/eager-keller-1pi265` and `main`, plus `workflow_dispatch`.
   - Concurrency: one group, cancel in progress.
   - It builds with pnpm, using the same Node and pnpm setup as ci.yml.
   - It publishes the output to the `gh-pages` branch with plain `git` commands, using `GITHUB_TOKEN` and `permissions: contents: write`. Use no third-party action, so there is no new dependency.
   - It replaces the branch content each time (single commit or force-push, the gh-pages branch only) and adds `.nojekyll`.
   - It does not change ci.yml's jobs or their behaviour.
2. Base path:
   - The app works under the `/kilo/` sub-path. Make the Vite `base` configurable for this build only, for example with an env var.
   - Tauri and Capacitor keep `/`. The default build output must be byte-for-byte unchanged in behaviour (check `git diff` of the default `vite build` assets is only hashes, or that `base` stays `/` by default).
   - Routing is hash-based. Check that deep links like `/kilo/#/register` load.
   - Storybook works under `/kilo/storybook/`.
3. Local proof:
   - Build exactly as the workflow does and serve the folder under a `/kilo/` prefix, for example a small static server script in your scratchpad.
   - With Playwright (`PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`), load `/kilo/`, go through the installer or trial-store path to the sale screen, add a line, and open `#/register`.
   - Also load `/kilo/storybook/`.
   - No 404 in the network log and no console errors except known ones (list them).
   - Take a screenshot of the sale screen and put its path in the report.
4. Docs:
   - `docs/harness/CI.md` gets a short "GitHub Pages test build" section: URL, what it contains, which branches deploy, and that it is a temporary test deployment.
   - Add the one-time human step: Settings › Pages › Build and deployment › Source « Deploy from a branch », branch `gh-pages`, folder `/ (root)`.
5. `pnpm lint`, `pnpm typecheck` and `pnpm --filter @kilo/desktop test` stay green. actionlint the workflow if it is available.

Never commit secrets. Simulator data only: no personal data, no real store data. Commit as `K-PLT-137: <summary>`. Work only inside your own worktree. Do not push.
