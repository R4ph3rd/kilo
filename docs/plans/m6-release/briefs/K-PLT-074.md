# Task brief: K-PLT-074 Release workflow

- Module: platform · Agent: build-agent · Model: sonnet · Plan: docs/plans/m6-release.md, wave 2 · Branch: kilo/m6-release

## Goal

Pushing a tag `vX.Y.Z` must publish a GitHub Release with every build attached, checksums and notes. Today CI builds the apps only on push to main and keeps them as run artifacts. Also make CI robust to the Docker Hub rate limit that failed main run 49897049103 (`postgres:17` pull, HTTP 429).

## Read first

1. CLAUDE.md, docs/plans/m6-release.md, docs/harness/CI.md
2. .github/workflows/ci.yml (jobs, artifacts names, Node versions, mobile jobs)
3. apps/server/package.json `package` script and docs/modules/platform.md (K-PLT-072: `apps/server/release/kilo-server-<version>/`)
4. scripts/version.mjs

## Owned paths

- .github/, scripts/, docs/harness/CI.md, .gitignore

## Acceptance criteria

1. `ci.yml` becomes callable (`workflow_call`) without changing its behaviour on push, PR and dispatch; its PostgreSQL services use a non-Docker-Hub mirror of the same image (e.g. `public.ecr.aws/docker/library/postgres:17`) to avoid the anonymous pull rate limit.
2. `release.yml`: on push of tags `v*`: checks the tag equals `v` + root version (fail otherwise); runs the CI jobs (checks, e2e, the four builds) via `workflow_call` with builds forced on; a `build-server` job runs `pnpm --filter @kilo/server package` and archives it as `.tar.gz` and `.zip`; a `smoke-server` job unpacks the archive on ubuntu and windows with Node 22, starts it, reads `/health` and `/setup/status` (version equals the tag); a `publish` job (`permissions: contents: write`, only this job) downloads all artifacts, renames them `kilo-<version>-windows-setup.exe`, `kilo-<version>-windows.msi`, `kilo-<version>-web.zip`, `kilo-<version>-android-debug.apk`, `kilo-<version>-ios-simulator.zip`, `kilo-server-<version>.tar.gz`, `kilo-server-<version>.zip`, writes `SHA256SUMS`, extracts the `## [X.Y.Z]` section of `CHANGELOG.md` as notes (`scripts/release-notes.mjs`, fails if missing), and creates the release with `gh release create` titled « Kilo X.Y.Z (pilote) ». `workflow_dispatch` with an input `version` creates a **draft** release instead (dry run), never a published one.
3. `scripts/release-notes.mjs` has a small test (node --test or vitest under scripts/), and `actionlint`-level sanity: run `npx --yes actionlint` only if available offline, else validate YAML with a node script; report what you ran.
4. CI.md documents the release process (tag, what gets published, dry run, unsigned builds per checklist M6-1). `apps/server/release/` git-ignored. lint and prettier clean.

## Escalate if

- A new third-party action is needed (prefer `gh` CLI and official `actions/*`).

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, confirm HEAD includes "M6 plan", then `pnpm install --frozen-lockfile`.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply the placeholder named in `docs/plans/post-mvp-checklist.md` and say so in the report.
- Commit on your task branch with `K-<MOD>-<NNN>: <summary>` and these trailers, never push:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- PostgreSQL for tests: `sudo bash scripts/dev-postgres.sh` (or as root), then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`. Playwright: Chromium is preinstalled, never run `playwright install`, pass `--trace off`, set `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` if needed; check no stale `vite preview` runs before e2e.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
- Never write files outside your worktree (no redirects to /, no unset $TMPDIR paths).
