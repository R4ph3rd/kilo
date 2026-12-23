# Task brief: K-PLT-125 Trial data: upload the generated product photos to the server

- Module: platform (desktop) · Agent: frontend-builder · Model: sonnet · Wave 4
- Depends on K-ANA-011 (photos merged on `kilo/m8-wave4`), K-PLT-117 (upload route), K-PLT-118 (`uploadImage`).
- Human: « il faut des images des produits dans les fiches produits » (photos generated locally, human decision).

## Owned paths

- `apps/desktop/src/features/settings/`: the pilot dataset loader UI, `pilotFixtures.ts` and `pilotDataset*`.
- `apps/desktop/src/features/storefront/`: reuse `uploadImage`.
- `apps/desktop/src/i18n/fr.ts`: additive keys only.
- `apps/desktop/e2e/`: the storefront or pilot spec.
- `docs/modules/platform.md`.

K-POS-033 is editing other desktop features in parallel, so keep to these paths.

## Context

- `analytics/fixtures/product-photos/manifest.json` holds `photos[]` entries with key, file (800×600 WebP), thumb (400×300), alt, sha256, bytes, width and height.
- The pilot fixtures carry `storefront.products[].photo`, a key into that manifest.
- `loadPilotDataset` (in packages/db) writes the storefront settings through `saveProductOnline`, without `imageId`.
- The server accepts `POST /v1/storefront/images`: manager device token, `image/webp` up to 2 MB. It returns `{imageId}`, and is idempotent by sha256.
- The upload is limited to 30 per device per minute (429 with `Retry-After`).

## Acceptance

1. After a trial dataset is loaded (Réglages › Données d'essai), on a paired manager device with the server reachable, the desktop uploads the 800×600 photo of every **published** product. Each distinct key is uploaded once, since many products share one, which is about 85 to 136 uploads.
   - It then sets `imageId` with `saveProductOnline`, keeping the other settings.
   - Respect the 30/min limit: throttle, and on 429 wait `Retry-After`. The full run may take a few minutes, so show progress (« Photos envoyées : 34 / 85 ») with `ProgressBar`. It is cancellable and resumable: skip products that already have an `imageId`.
   - Bundle the photos lazily (Vite `import.meta.glob` with `?url`, fetched as a Blob at upload time). Do not inline them in the JS bundle.
2. When the device is offline, unpaired or not a manager, or the server is unreachable:
   - the dataset still loads;
   - a banner explains that the photos will be sent later, with a button « Envoyer les photos d'essai » in Gestion › Boutique en ligne › Produits that runs the same resumable upload.
3. Tests:
   - unit tests with a mocked fetch: dedup by key, throttle and `Retry-After`, resume, error paths and the `imageId` writes;
   - an e2e against the real e2e server: load the bulk trial store, run the upload (it may take about 3 minutes because of the limit). If that is too slow for e2e, upload a subset through a test hook, then check that `GET /v1/public/storefront` products have `imageId` and `/v1/public/images/:id` serves `image/webp`.
4. Run `pnpm --filter @kilo/desktop test`, typecheck, e2e on a free port, `pnpm lint` and prettier. Report the size the desktop `dist` gains.

## Working rules

- Setup: `git fetch origin kilo/m8-wave4 && git switch -C $(git branch --show-current) origin/kilo/m8-wave4`, HEAD must include "M8: brief K-PLT-125", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md (goal and decisions D1-D8) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens. A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green (port 4173 may be held by a stale preview from another worktree: then run with a config copy outside the repo on a free port): you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-125: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
