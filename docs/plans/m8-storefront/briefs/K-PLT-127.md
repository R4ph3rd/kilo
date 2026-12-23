# Task brief: K-PLT-127 Desktop image upload keeps transparency

- Module: platform (desktop Gestion › Boutique en ligne) · Agent: frontend-builder · Model: sonnet · Wave 4
- Source: K-PLT-122 follow-up report. `imageUpload.ts` flattens every upload onto `--surface` and encodes JPEG, so a transparent cut-out loses its alpha and shows as a coloured rectangle on the store's tinted ground.
- Decision (orchestrator, D10): the store shows every product image with `fit="contain"` on its aisle tint, merchant photos included, for one consistent look.

## Owned paths

`apps/desktop/src/features/storefront/`, `apps/desktop/src/i18n/fr.ts`, `docs/modules/platform.md`.

## Changes

1. `imageUpload.ts`: when the source has transparency (PNG or WebP with any alpha < 255, checked on the canvas), keep it: resize if needed and encode WebP with alpha (fallback PNG if the browser cannot encode WebP), never flatten. Opaque sources keep the current JPEG path. Respect the server limits (JPEG/PNG/WebP, 2 MB, magic bytes): check the server accepts `image/webp` and `image/png` (K-PLT-117 `POST /v1/storefront/images`) and say so in the report.
2. `ImagePicker.tsx` preview: `ProductImage fit="contain"` with `categoryLabel` set to the product's aisle name, so the preview matches the store.
3. Tests: transparent PNG keeps alpha and is sent as WebP/PNG; an opaque JPEG still goes the JPEG path; preview props.

## Acceptance

`pnpm --filter @kilo/desktop test`, typecheck, `pnpm lint` (repo root, exit 0, run after your last edit), prettier on changed files green.

## Working rules

Setup: `git fetch origin kilo/m8-wave4 && git switch -C $(git branch --show-current) origin/kilo/m8-wave4` (HEAD includes "M8: briefs K-DSY-032, K-PLT-127"), `pnpm install --frozen-lockfile`. DS components only, no new dependency. Commit `K-PLT-127: <summary>` with trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`. Never push. Report in the standard format.
