# Task brief: K-PLT-121 Version 0.0.3, CHANGELOG, install guide

- Module: platform (release) · Agent: build-agent · Model: haiku · Wave 3

## Owned paths (granted for this task)

- `package.json` (root `version` only).
- `packages/db/package.json` (`version` only).
- `apps/desktop/src-tauri/tauri.conf.json` and `apps/server-launcher/src-tauri/tauri.conf.json` (`version` only).
- `packages/db/src/kilo/version.ts`, `apps/server-launcher/src/mock.ts` and `apps/server-launcher/src/App.test.tsx` (version string only).
- `CHANGELOG.md`, `docs/pilot/install.md`.

Use `git show ab6b86b b63eb31` as the model: these two commits bumped to 0.0.2. Change `0.0.2` to `0.0.3` in exactly the same places.

## Acceptance criteria

1. Every version string above reads `0.0.3`. `grep -rn "0\.0\.2"` over those files finds nothing. Do not change other occurrences in the repo, e.g. the CHANGELOG history or test fixtures.
2. Add a `CHANGELOG.md` section `## 0.0.3` at the top, in French like the previous sections, titled « Boutique en ligne (click & collect), phase 1 ». Bullets:
   - New web site « Boutique » (the web download `kilo-0.0.3-web.zip`, also served by the Kilo server at `http://<adresse du serveur>:<port>/boutique/` on the store network). It has a home page with promo banners, current baskets and offers, favourites and shelves, then category pages, search, product and offer pages, a cart kept in the browser, and a weight choice for bulk products with an estimated price. It works on phone and desktop.
   - It shows only the products published by the store, with price TTC, promo price, an « en stock / bientôt épuisé / épuisé » level (never the quantity), photo or illustration.
   - « Commander » and « Se connecter » show « Bientôt disponible » (Décision provisoire: online ordering and customer accounts come in the next version).
   - Caisse: new Gestion › « Boutique en ligne »: publish products, descriptions, photos (resized automatically), banners, baskets and percent offers (shown online only, not applied at the till: Décision provisoire), pickup info, link to the shop.
   - Serveur: public read-only catalogue API, product photos, `/boutique/` served by the server and by Kilo Serveur. New optional settings `KILO_STOREFRONT_ORIGINS`, `KILO_STOREFRONT_STORE_ID`, `KILO_STORE_DIR`.
   - Données d'essai: the trial stores come with a ready online shop.
   - Note: the POS is no longer published as a web build. Windows, Android and iOS are unchanged.
3. `docs/pilot/install.md`:
   - Replace the version in the download names.
   - Add a section « Boutique en ligne », in French, for non-technical store staff:
     - how to open the shop from another device on the store Wi-Fi (`http://<adresse du serveur>:<port>/boutique/`, the same address as in Réglages, with `/boutique/` appended);
     - how to publish products from Gestion › Boutique en ligne;
     - that only manager devices can upload photos;
     - that the shop is reachable on the store network only for now, with internet publication coming later;
     - how to host `kilo-0.0.3-web.zip` elsewhere: edit `config.json` `apiBaseUrl` to the server address, and add that site's address to `KILO_STOREFRONT_ORIGINS` on the server.
4. Checks: `pnpm exec prettier --check .`, `pnpm --filter @kilo/server-launcher test`, `pnpm --filter @kilo/db test`.

## Working rules

- Setup: `git fetch origin kilo/m8-storefront && git switch -C $(git branch --show-current) origin/kilo/m8-storefront`. HEAD must include "M8: brief K-PLT-121". Then run `pnpm install --frozen-lockfile`.
- No edit outside the owned paths above. No new dependency.
- Commit with `K-PLT-121: <summary>` and the trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`. Never push. Add files by name.

## Report

Use the format in docs/harness/templates/agent-report.md, with the commit hash and the check results.
