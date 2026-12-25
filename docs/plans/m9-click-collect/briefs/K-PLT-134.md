# K-PLT-134 Hosting kit, tagged release publishing, version 0.1.0

- Owner: build-agent · sonnet · Wave 1 · Paths: root configs, `.github/`, `scripts/`, package manifests (version fields only), `deploy/` (new), `docs/pilot/` (new hosting guide), `CHANGELOG.md`, `docs/harness/CI.md`.

## Deliver

1. Release workflow (`.github/workflows/release.yml`): new input `publish` (boolean, default true). When true, the publish job creates the tag `v<version>` on the dispatched commit (fail if the tag exists on another commit) and publishes the GitHub Release as non-draft, marked latest, with the same assets and notes; when false it keeps today's draft behaviour. Use the workflow `GITHUB_TOKEN` with `contents: write` only. Keep the CHANGELOG `## [X.Y.Z]` heading check. Document it in docs/harness/CI.md.
2. Version 0.1.0 in every manifest that carries the app version (follow how 0.0.3 was set: grep for 0.0.3 in package.json files, tauri.conf, capacitor config, server version). Add a `## [0.1.0] - unreleased` CHANGELOG section stub with one line « Click & collect : commandes en ligne (en cours) »; the orchestrator fills it at the end.
3. Hosting kit in `deploy/`: `Dockerfile` for the server (multi-stage, node 22 slim, runs the packaged server, serves `/boutique/`, non-root user, healthcheck on `/v1/health` or the existing health route), `compose.yaml` with the server, PostgreSQL 16 (volume, init of the two Kilo accounts consistent with the guided installer's recommended setup or via the server's setup mode), and an https reverse proxy (Caddy) with `KILO_DOMAIN` env; `.env.example` without secrets. A CI job (in ci.yml, on push and PR) runs `docker compose -f deploy/compose.yaml config` and builds the image without pushing, if docker is available on the runner; otherwise validates YAML. No new npm dependency.
4. Guide `docs/pilot/hosting.md` in French: what it is for (the boutique and order API reachable from the internet), domain and DNS, starting with compose, https automatic certificates, backups (reuse the existing backup command), updating, security notes (rate limits, CORS `KILO_STOREFRONT_ORIGINS`), and the « Décision provisoire » note M9-7/M9-8.

## Acceptance

`pnpm lint`, prettier, `node scripts/release-notes.mjs 0.0.3` still works, actionlint if available (else a YAML parse), `docker compose config` if docker exists locally (report if not), and `pnpm -r test` unaffected.
