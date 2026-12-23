# Task brief: K-ANA-012 Simple transparent fruit and vegetable images (replaces the K-ANA-011 photos)

- Module: analytics · Agent: analysis-agent · Model: sonnet · Wave 4
- Human feedback 2026-12-23: « Les images c'est trop pourri. Génère des images simples des fruits et légumes en background transparent et pour les produits spécifiques ne mets pas d'image. »
- This supersedes K-ANA-011: the scene photos (wooden boards, jars, bags, packs) are rejected.

## Owned paths

- `analytics/` only: the generator under `analytics/src/kilo_analytics/photos/`, its output in `analytics/fixtures/product-photos/`, the `storefront` section of `pilot_bulk.json` and `pilot_greengrocer.json`, `pilot_schema.json` if needed, tests and README.

## What to produce

- **Only fresh fruits and vegetables** (and fresh herbs). One image per produce type, e.g. pomme rouge, pomme verte, poire, clémentine, orange, citron, banane, kiwi, fraise, raisin, melon, pastèque, abricot, pêche, cerise, prune, avocat, carotte, poireau, pomme de terre, oignon, ail, échalote, tomate, concombre, courgette, aubergine, poivron, salade, chou, chou-fleur, brocoli, épinard, radis, betterave, navet, céleri, fenouil, courge/potiron, champignon, haricot vert, petits pois, persil, basilic, menthe, etc. Choose the keys from the produce names in both pilot fixtures.
- **Style: simple and clean.** A single subject (one fruit, or a small natural group such as a bunch of grapes or 2 or 3 cherries), centred, on a **fully transparent background**: no board, no plate, no table, no backdrop, no vignette, no cast shadow box, no text. A clean illustrative look in the spirit of good product icons: crisp silhouette, accurate shape and colour, soft volume shading (one or two gradients), a subtle highlight, stem and leaf where relevant. Consistent across the set: same light direction, same framing (subject fills about 80 % of the square), same level of detail. It must read instantly as the fruit at 96 px and look good at 600 px.
- **Format:** square 600×600 **PNG or WebP with alpha** (check the alpha channel is real: corners fully transparent), each 60 KB or less, plus a 200×200 thumb. Deterministic.
- **Delete** every K-ANA-011 image that is not fresh produce (bulk, packaged, droguerie, emblems, scenes) and the old produce scene photos; the manifest lists only the new images, `kind: "produce"`, generator version `k-ana-012/1.0`.
- **Fixtures:** in the `storefront` section of both pilot fixtures, only fresh fruit, vegetable and herb products get `photo: <key>` (keyword match on the name, checked by hand). **Every other product (bulk, épicerie, fruits secs, légumineuses, céréales, crèmerie, boissons, droguerie, conserves, `_pk` categories…) has no `photo` field.** A coverage report lists produce products without a key and confirms 0 non-produce products carry a photo.

## Approach (no new dependency)

- Keep rendering locally with the pre-installed Chromium through Playwright (`require('playwright')`, `chromium.launch()` with no options), drawing each subject in SVG and exporting with a transparent background (`page.screenshot({ omitBackground: true })` on a transparent page, or canvas `toDataURL('image/webp')`). No download, no third-party image, no PIL.
- Simplify: drop the scene, container and grain code paths. One SVG builder per produce shape family (round fruit, elongated, bunch, leafy, root, allium, cucurbit, herb sprig, mushroom, pod) with per-key parameters.

## Acceptance

1. `analytics/fixtures/product-photos/` holds only the new produce images, their thumbs and `manifest.json` (key, file, thumb, alt in French such as « Pomme rouge, illustration », sha256, width, height, kind, generator_version).
2. pytest: manifest integrity, files exist, magic bytes, size budget, **alpha present with the four corners fully transparent**, every `photo` key in the fixtures exists, **no non-produce product has a `photo`**. A render test on 2 keys runs when Chromium is available and is skipped otherwise. `cd analytics && uv run pytest` green; `pnpm --filter @kilo/db test` still green (the loader reads the fixtures).
3. Contact sheet `analytics/out/k-ana-012/contact-sheet.png` (git-ignored), on a checkerboard and on a light green tint, so transparency is visible. Look at it critically and iterate until every image is clean and recognisable; list the weakest ones in the report.
4. README section updated: « Images fruits et légumes (K-ANA-012) », how to regenerate, synthetic illustrations, produce only.

## Working rules

- Setup: `git fetch origin kilo/m8-wave4 && git switch -C $(git branch --show-current) origin/kilo/m8-wave4`. HEAD must include "M8: brief K-ANA-012". Then `pnpm install --frozen-lockfile` and `uv sync` in analytics.
- No new dependency. No edit outside `analytics/`.
- Commit with `K-ANA-012: <summary>` and the trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`. Use `git rm` for the deleted images. Never push. Add files by name.

## Report

Format in docs/harness/templates/agent-report.md, with the commit hash, the list of keys, the coverage numbers, the total size and the contact sheet path.
