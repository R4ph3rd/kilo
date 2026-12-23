# Plan: M8 Boutique en ligne (click & collect), phase 1

- Slug: m8-storefront
- Date: 2026-12-17
- Branch: kilo/m8-storefront (from the working branch at ce5f06a, 0.0.2)
- Status: IN_PROGRESS
- Release: 0.0.3, after review APPROVE, merge to main, green CI.

## Goal

The human's request (2026-12-17): « Le build web de l'app doit être le site qui permet aux clients de passer leurs commandes en click & collect. Ils doivent pouvoir s'y connecter, ou passer commande en 1 clic sans compte, naviguer dans le store du magasin, voir le panier. Le store doit être soigné niveau UI, avec des images des articles, des bannières de promo, paniers et offres en cours, compatible desktop et mobile. Dans un premier temps, construire le site et le connecter aux données du serveur ; quand c'est propre, publier une nouvelle release. Dans un second temps, l'infra technique (comptes, commandes envoyées au serveur, etc.). »

Phase 1 (this plan, release 0.0.3): a polished, responsive storefront (`apps/store`) that reads the store's live catalogue, prices, availability, images, promo banners and offers (« paniers ») from the Kilo server; a local cart; the store manager edits what is published online from the till (Gestion › Boutique en ligne). Phase 2 (M9, separate plan): customer accounts, one-click guest orders sent to the server, order queue at the till, public hosting.

## Spec references

- docs/specs/mvp-spec.md: catalogue, pricing (TTC display, rounding), stock (availability), invariants 1, 3, 8, 10.
- This is a new surface not in the MVP spec; the human's request above is the source.

## Modules involved

- design-system: storefront components and a responsive layout mechanism.
- core and db: storefront domain (online flag, description, image ref, banners, offers, pickup info) as append-only events, and a pure storefront projection.
- server: public read-only storefront API, product images, static serving of the store on the LAN.
- desktop: Gestion › « Boutique en ligne » editor.
- store (new app `apps/store`): the site.
- analytics: trial datasets gain storefront content.
- CI and release: the web build becomes the store.

## Tasks

| ID | Module | Owner | Model | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| K-DSY-024 | design-system | design-system-agent | sonnet | - | brief; design-system tests, stories, INDEX |
| K-PLT-116 | platform (core, db) | backend-builder | sonnet | - | brief; core and db tests |
| K-ANA-010 | analytics | analysis-agent | sonnet | K-PLT-116 (contract in brief) | brief; pytest |
| K-PLT-117 | platform (server) | backend-builder | sonnet | K-PLT-116 | brief; server tests with PostgreSQL |
| K-PLT-118 | platform (desktop) | frontend-builder | sonnet | K-PLT-116, K-PLT-117, K-DSY-024 | brief; desktop tests |
| K-PLT-119 | platform (store) | frontend-builder | sonnet | K-DSY-024, K-PLT-117 | brief; store tests, e2e desktop and mobile |
| K-PLT-120 | platform (CI) | build-agent | sonnet | K-PLT-119 | brief; workflow checks |
| K-PLT-121 | platform | build-agent | haiku | all | version 0.0.3, CHANGELOG, guide |
| K-DSY-028 | design-system | design-system-agent | sonnet | - | feedback items 1, 2, 11, 12: ticket swipe actions, scrolling ticket, tile tap feedback, pin-edit icon |
| K-DSY-029 | design-system | design-system-agent | sonnet | - | items 3, 5, 7, 8, 10: dialog scroll and close, sliding tabs, weighing and bag tares, bin and price row alignment |
| K-DSY-030 | design-system | design-system-agent | sonnet | - | item 13: catchy storefront landing components |
| K-POS-034 | pos (db) | backend-builder | sonnet | - | items 6, 9, 10: recover abandoned ticket, bag tare settings, trial data with bins and prices |
| K-PLT-123 | platform (server, installer) | backend-builder | sonnet | - | item 14: « Repartir de zéro » archives existing data |
| K-PLT-126 | platform (server, installer) | backend-builder | sonnet | K-PLT-123 | item 14 revised: « Repartir de zéro » really deletes (human decision 2026-12-23) |
| K-ANA-012 | analytics | analysis-agent | sonnet | - | simple transparent fruit and vegetable images, none for specific products (feedback 2026-12-23) |
| K-DSY-031 | design system | design-system-agent | sonnet | K-ANA-012 | cut-outs on tints, image-less cards |
| K-PLT-125 | platform (desktop) | frontend-builder | sonnet | K-ANA-012 | trial store uploads produce photos |
| K-DSY-032 | design system | design-system-agent | sonnet | K-DSY-031 | HeroBanner contain, larger plate subjects |
| K-PLT-127 | platform (desktop) | frontend-builder | sonnet | - | image upload keeps transparency |
| K-DSY-033 | design system | design-system-agent | sonnet | K-DSY-032 | HeroBanner contain slides without image show the tint only |
| K-POS-035 | pos (e2e) | frontend-builder | haiku | K-DSY-029 | e2e close-button locators exact |
| K-POS-036 | pos (core, db), server setup | backend-builder | sonnet | review round 1 | recovery restores cancelled lines and discounts; delete-existing checks the target is Kilo |
| K-DSY-034 | design system | design-system-agent | sonnet | review round 1 | till layout never clips; image-less CategoryTile |
| K-POS-037 | pos (desktop) | frontend-builder | sonnet | review round 1 | price-changed marker scope; installer naming |
| K-PLT-128 | platform (store) | frontend-builder | sonnet | review round 1 | bulk stat, eager hero, D2 wording |
| K-ANA-013 | analytics | analysis-agent | sonnet | review round 1 | trial storefront copy never promises a prepared order |
| K-POS-038 | pos (desktop tests) | frontend-builder | sonnet | review round 2 | recovery tests wait for the remount |
| K-PLT-129 | server setup | backend-builder | sonnet | review round 2 | delete-check integration coverage |
| K-ANA-011 | analytics | analysis-agent | sonnet | - | product photos generated locally (human decision 2026-12-17) |
| K-PLT-124 | platform (server, launcher) | backend-builder | sonnet | - | bug: deleted database reported as « PostgreSQL introuvable » |
| K-POS-033 | pos (desktop) | frontend-builder | sonnet | K-DSY-028, K-DSY-029, K-POS-034 | items 1-5, 7-12 in the till |
| K-PLT-122 | platform (store) | frontend-builder | sonnet | K-DSY-030 | item 13: catchy landing in apps/store |

## Waves

1. K-DSY-024, K-PLT-116, K-ANA-010
2. K-PLT-117, then K-PLT-118, K-PLT-119, K-PLT-120
3. K-PLT-121
4. Human feedback 2026-12-17 (14 items): K-DSY-028, K-DSY-029, K-DSY-030, K-POS-034, K-PLT-123, then K-POS-033 and K-PLT-122
5. `/test`, review loop until APPROVE, merge to the working branch and main, release 0.0.3.

## Decisions taken by the orchestrator (provisional, listed in docs/plans/post-mvp-checklist.md as M8-x)

- D1 Web build: the release asset `kilo-<v>-web.zip` becomes the storefront (`apps/store`), with Storybook kept at `/storybook/`. The POS stays a desktop, Android and iOS app (the Capacitor shells keep wrapping the desktop build). The POS web build is no longer published.
- D2 Phase 1 has no customer account and no order submission: no personal data is collected (invariant 10 holds). The cart is kept in the browser. « Commander » opens a clear « Bientôt : commande en un clic et retrait en magasin » notice (Décision provisoire).
- D3 Phase 2 (accounts, guest orders with a name and phone number) needs invariant 10 to change: « No personal customer data in the MVP ». The human asked for accounts, so M9 will amend it, with RGPD items (consent, retention, deletion on request, data export, legal notices) in the checklist. CLAUDE.md is changed only with the human's explicit confirmation at M9 planning.
- D4 Reachability: in phase 1 the Kilo server also serves the built store at `/boutique/` on the store LAN (plain http allowed only on the LAN, M6-6). Public internet hosting (domain, https, reverse proxy or tunnel) is phase 2.
- D5 Data exposed publicly: only products marked « en ligne » by the manager, their name, description, category, TTC price (per unit or per kg), active offer price, availability level (« en stock », « bientôt épuisé », « épuisé », never the quantity), image. Nothing about costs, margins, suppliers, lots or tickets.
- D6 Images: uploaded from the till (Gestion), resized in the browser before upload (no new dependency), stored by the server in PostgreSQL (additive migration), served with cache headers. Products without a photo show a category illustration from the design system.
- D7 Offers (« paniers et offres en cours »): a named offer with a description, an image, a validity period and either a list of products with quantities and a TTC price (panier) or a percentage off listed products. Phase 1 displays them; the till does not apply them to sales yet (no fiscal impact). Applying offers at the till is a later decision (checklist).
- D8 No new dependency: React, Vite and the design system already in the repo; routing by URL hash or the History API in a few lines.

- D9 Installer « Repartir de zéro » (feedback item 14) archives the existing database, roles and config under a dated name instead of deleting them, because invariant 10 forbids deletion. True deletion needs the human to amend invariant 10 (M8-14).
- D9 (revised 2026-12-23) Human decision: « Suppression ». « Repartir de zéro » now really deletes: DROP DATABASE and DROP ROLE for the Kilo database and roles, and deletes the config file (K-PLT-126). This is a scoped, human-approved exception to invariant 10: only the installer, only in setup mode, only after a typed confirmation. No application path of the running app deletes data. Fiscal retention of deleted tickets is tracked as M8-18.
- D10 Product images are shown with `fit="contain"` on the aisle tint everywhere in the store, merchant photos included, for one consistent look. Products without an image show the tint and the aisle name, no illustration (feedback 2026-12-23).
- D11 (orchestrator, review round 1) The no-image rule also covers aisle tiles: a tile without a produce cut-out shows the tint and label only. Store copy never implies a prepared order (D2): « Composez votre liste ici, retrouvez tout en rayon ».
- Note: K-DSY-025/026/027 were delivered inside K-DSY-024's brief scope (storefront components) and K-DSY-033 and K-POS-035 were briefed inline in the spawn prompts; their scope is recorded in the rows above and in the merge commits.

## Risks

- The site and the till both touch `apps/desktop/src/i18n/fr.ts` and the design system: additive changes, resolved at merge.
- The server has no product projection today: K-PLT-116 adds a pure projection in `@kilo/core` (shipped in the packaged server), K-PLT-117 builds it from the event log with caching.
- Image storage grows the database: size limits and one image per product, offer or banner.

## Definition of done

All tasks merged, `/test` green (including store e2e on desktop and mobile viewports), review APPROVE, merged to main with green CI, release 0.0.3 draft built and its assets verified.
