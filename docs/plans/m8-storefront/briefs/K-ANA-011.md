# Task brief: K-ANA-011 Locally generated product photos for the trial and demo stores

- Module: analytics · Agent: analysis-agent · Model: sonnet · Wave 4
- Human decision 2026-12-17: « Photos générées en local ». No download and no third-party images. The photos must look as realistic as possible.
- Human feedback: « sur le site web, il faut pas uniquement des svg, il faut des images des produits dans les fiches produits ! »

## Owned paths

- `analytics/`: a new generator under `analytics/src/kilo_analytics/photos/` or `analytics/scripts/`, its output in `analytics/fixtures/product-photos/`, and the `storefront` section of `pilot_*.json`.
- The README section.

## Approach (no new dependency)

- PIL is not installed and adding it is a new dependency, which is forbidden. Render with the pre-installed Chromium through Playwright from a small Node script. `require('playwright')` works from any directory, and `chromium.launch()` needs no options.
- Each photo is a procedurally drawn scene in HTML/SVG/Canvas, rasterised by Chromium to **WebP** with `page.screenshot({type: 'jpeg'})`, then `canvas.toDataURL('image/webp', 0.82)` inside the page.
- Draw physically plausible scenes:
  - soft studio background with a gentle vignette;
  - a key light, giving radial-gradient shading on rounded produce and a specular highlight;
  - a contact shadow and slight noise/grain (an SVG `feTurbulence` filter);
  - variation per item: shape, colour hues, count and arrangement.
- Containers by kind:
  - fresh produce on a wooden board or in a small crate;
  - bulk goods (legumineuses, céréales, fruits secs, pâtes, farines, épices, thé/café) as a heap in a glass jar or kraft bag, with grains or particles drawn individually;
  - packaged goods (conserves, biscuits, boissons, huiles, droguerie, `_pk` categories) as a plain, unbranded jar, can, bottle or box with a neutral label band. No logos or real brand names.
- **One distinct photo per product type** is enough: about 60 to 90 keys, e.g. pomme-rouge, poire, clementine, citron, banane, carotte, poireau, courge, tomate, salade, champignon, lentilles-vertes, pois-chiches, riz, quinoa, amandes, raisins-secs, pâtes-courtes, farine, café-grains, thé, huile-bouteille, biscuits, savon, etc. Choose the keys from the product names of both pilot fixtures.
- Output: 800×600 WebP, each 60 KB or less, all of them 6 MB or less. Plus a 400×300 variant if cheap.
- Deterministic from the seed.

## Acceptance

1. `analytics/fixtures/product-photos/<key>.webp` and `analytics/fixtures/product-photos/manifest.json` (key, file, alt text in French, sha256, width, height, generator version).
2. In the `storefront` section of `pilot_bulk.json` and `pilot_greengrocer.json`, every product gets `photo: <key>`. Match the photo key from its name (keyword table plus a category fallback), with a coverage report. At least 95 % of online products have a photo whose key matches the product's nature. Note: the loader K-POS-034/K-PLT-125 uploads them and sets the `imageId`.
3. pytest checks the manifest integrity, that the files exist and are WebP (magic bytes), the size budget, and that every `photo` key exists. A test runs the renderer on 2 keys if Chromium is available, and is skipped otherwise.
4. Contact sheet: write `analytics/out/k-ana-011/contact-sheet.png` (git-ignored, under 10 MB), a grid of all photos. Look at it critically and iterate on the ugliest ones: no flat clip-art look, believable lighting and texture. List what still looks weak.
5. README section « Photos produits (K-ANA-011) »: how to regenerate, and that the photos are synthetic and not real products.

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`. HEAD must include "M8: brief K-ANA-011". Then run `pnpm install --frozen-lockfile` if you use Node, and `uv sync` in analytics.
- No new dependency in pyproject or package.json. No edit outside `analytics/`.
- Commit with `K-ANA-011: <summary>` and the trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`. Never push. Add files by name.

## Report

Use the format in docs/harness/templates/agent-report.md, with the commit hash, the coverage numbers, the total size and the contact sheet path.
