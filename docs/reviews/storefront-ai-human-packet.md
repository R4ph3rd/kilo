# storefront-ai — human review packet

- Branch: `kilo/storefront-ai`, cut from `kilo/ui-feedback` at 9b056c8. 220 files changed.
- Plan: `docs/plans/storefront-ai.md`. Tests: `docs/reviews/storefront-ai-test.md`.
- Reviews:
  - `storefront-ai-round-1.md`: CHANGES_REQUESTED, F1 featured cards gap.
  - `storefront-ai-round-2.md`: CHANGES_REQUESTED, F1 offers row gap.
  - `storefront-ai-round-3.md`: **APPROVE**.
- Not merged into the working branch: that waits for your decision. `kilo/ui-feedback`, the base, is itself still waiting for your F16 decision.

## Review status

Round 3 approved with no MAJOR finding left. Final gates at 67ced0f:
- install, lint, typecheck and build pass;
- 3,266 unit tests pass (core 812, design-system 718, server-launcher 22, db 531 plus one skip that predates this plan, server 529, store 80, desktop 574);
- pytest 246, scripts 42 and `site:check` pass;
- Playwright: desktop 40/40, store 28 plus 2 deliberate skips on the mobile project;
- golden vectors are byte-identical;
- `cargo check` was not run: this host has no GTK or WebKit, and `src-tauri` is unchanged.

## What changed, in plain language

### Your store fixes (wave 0)
- **Base layer:** the shadcn/ui base layer is in `packages/design-system/src/ui/`:
  - Card, Button, Badge, Sheet and Dialog, ported from shadcn/ui (MIT) with Radix logic;
  - styled only with Kilo tokens, no Tailwind;
  - ProductCard, Button, IconButton, Badge, CartDrawer and Dialog are rebuilt on it, with the same API;
  - apps never import `src/ui/` directly.
- **« Nos coups de cœur » cards:** padding, gaps and rows are aligned. Picture-to-name is 16 px in every card, including mixed rows with AI images (review F1).
- **Empty cart button:** the icon is centred, 48×48.
- **Banner:** « Vrac · Local · De saison » is removed from the home.

### AI product images
- **Core and db:**
  - three append-only events: `product.image_generated`, `offer.image_generated` and `storefront.ai_settings_set`;
  - « personal photo always wins »;
  - a deterministic prompt builder for products and baskets: photorealistic, wooden crate or kraft bag, no text, logo, people or brand;
  - a stale rule when a sheet or a basket changes;
  - French category labels in prompts.
- **Analytics:** a Python reference and 43 golden prompt cases. `analytics/reports/image_prompts_review.md` has 30 prompts from the pilot catalogue for you to read.
- **Server:**
  - Gemini adapter over `fetch` and a fake provider for tests: CI makes no real call;
  - queue with retry and backoff, and a daily cap of 50 per Paris day;
  - the key is encrypted with AES-256-GCM, never returned, logged or put in an event;
  - manager-only routes;
  - generation on publish or on request;
  - devices cannot push AI events;
  - migration 0008 only adds tables.
- **Desktop:**
  - Réglages › « Images IA »: switch, provider, model, cap, masked key with Remplacer, Retirer and Tester;
  - Gestion › Boutique: an image status per product and basket, « Régénérer » and « Générer les images manquantes »;
  - works offline: the panel shows it, and the till never waits.
- **Store:** badge « Image IA » and caption « Image générée par IA, non contractuelle » on product and offer cards, the product page and the offer page. Slots without room for the label show personal photos only.

### LLM-guided site customisation
- **Site config:**
  - one file, `apps/store/site/site.config.json`, read at run time;
  - a fixed section catalogue: hero, banners, offers, categories, featured, text, hours, story and footer;
  - order and visibility;
  - a theme: preset plus overrides of colours, radius and two fonts from an allowlist;
  - logo and texts;
  - an invalid file falls back to the default site, with a French error panel in dev.
- **Design system:**
  - a theme contract with a contrast validator (WCAG AA);
  - 5 OFL fonts bundled, about 300 KB, with no CDN;
  - 3 presets: « épicerie vrac », « primeur » and « bio nature »;
  - a header logo slot of any ratio;
  - long words never overflow.
- **`pnpm site:check`** checks:
  - the config, the images (png, jpg, webp or avif, no svg, 1 MB and 2400 px max, 15 MB total) and the allowed files;
  - then the store build.
- **`node scripts/export-boutique.mjs <dossier>`** writes a standalone template:
  - the prebuilt store and `site/`;
  - a standalone checker and a local preview;
  - `AGENTS.md` and `CLAUDE.md` guardrails: edit only `site/`, check before committing, undo with `git revert`;
  - a README for a novice and 11 French prompts (`PROMPTS.md`);
  - workflows: a check plus a guard that fails on changes outside `site/`, and a GitHub Pages deploy.
- **Desktop:** Réglages › « Personnaliser mon site »: a 6-step guide, the prompt library read from the template's single JSON source, and what can and cannot change.

## How to try it

- **GitHub Pages** (after Settings › Pages › branch `gh-pages`, `/ (root)`):
  - `/kilo/store/` is the default demo store, with one product and one basket flagged as AI images to show the label;
  - `/kilo/store-theme/` is the sample « primeur » site;
  - `/kilo/` is the till; a pill links to both stores.
  The last Pages run was dispatched on `kilo/storefront-ai` at 631f44d. A new run is needed to include the review fixes.
- **Local store:** `pnpm --filter @kilo/store build`, then serve `apps/store/dist`, then open `/?demo=1`. To try a customisation, edit `apps/store/site/site.config.json` and run `pnpm site:check`.
- **Template:** `node scripts/export-boutique.mjs /tmp/ma-boutique`, then `cd /tmp/ma-boutique && node tools/site-check.mjs && node tools/preview.mjs`.
- **AI images end to end, with no real key:** start the server with `KILO_AI_FAKE_PROVIDER=1` and `KILO_SECRET_KEY=<16 characters or more>`. In Réglages › Images IA, choose provider `fake` and save any key, then use « Générer » in Gestion › Boutique.
- **Real Gemini:** set `KILO_SECRET_KEY`, enter your key, set the model, then « Tester » and one « Générer » (see decision 2).

## Invariants checked (evidence in round 1 and round 3, « Checked and holding »)

1. **Append-only:**
   - AI events go on the server's own `kilo-server` hash chain under the device lock;
   - the attempts table refuses update, delete and truncate;
   - ingest refuses AI events and the reserved device id from devices.
2. **Offline:** AI work is fire-and-forget after a push. The till never calls it.
3. to 9. **Unchanged:** no pricing, scale, FEFO, grid or receiving code changed.
10. **No deletion:**
   - migration 0008 only adds tables;
   - removing the key only blanks a configuration field;
   - no event or image is deleted;
   - no personal customer data.

## Residual risks and open MINOR / NIT findings

- **Caption strip:** it covers the bottom of the photo:
  - product cards: 44 of 167 px at 1280 px, two lines;
  - offer cards: 26 px, one line;
  - offer detail page: 26 of 665 px.
  The product detail page shows it under the picture, so the two detail pages differ (round 3 F1). A shorter legal wording would make the strip one line.
- **Daily cap:** one cap unit can cost up to 4 provider calls, because of retries and a 90 s timeout (round 1 F2).
- **Server queue:** jobs live in memory. A restart drops waiting jobs; « Générer les images manquantes » recovers them.
- **Stale basket image (P1):** it is hidden from the public API but still served by its direct image id.
- **Template guard:**
  - it runs in the template's own workflow, so an edit that also changes `check.yml` could disable it; the guides forbid it;
  - there is no update path yet for an already customised shop repository.
- **Flaky desktop tests:** they pass on rerun and are not touched by this plan: `MobileScan.test.tsx` and `LabelsScreen.test.tsx` « shows why a label is blocked… ».
- **Wide logo:** a 5:1 logo is about 12 px high on a 360 px phone.
- **NITs:**
  - the e2e spread checks only catch the defect through their 24 px bound;
  - the desktop imports `scripts/boutique-template/prompts.fr.json` and `apps/store/src/site/catalogue.ts` across apps (S-8);
  - the K-DSY-043 audit was written down only by the round 3 reviewer.

## Decisions for you

1. **New dependencies (human gate):**
   - direct, in `packages/design-system`: `@radix-ui/react-slot`, `@radix-ui/react-dialog`, `class-variance-authority` (Apache-2.0) and `clsx`;
   - pulled in by `react-dialog`, all MIT: 14 `@radix-ui/*` internals plus `react-remove-scroll`, `react-remove-scroll-bar`, `react-style-singleton`, `use-callback-ref`, `use-sidecar`, `get-nonce` and `detect-node-es`.
   Confirm.
2. **Real Gemini run (blocking before real use):**
   - the adapter has never called the real API;
   - the default model `gemini-2.5-flash-image` is a provisional default from memory;
   - someone with a key sets the model and runs one real generation, checking JPEG output and the 2 MB limit (S-2).
3. **FISCAL:**
   - the server writes AI events on its own unsigned `kilo-server` chain;
   - K-PLT-138, in the base branch, changed how trial events are stored;
   - no ticket, closure or archive code changed.
   Confirm (S-4).
4. **AI label wording:** « Image générée par IA, non contractuelle » needs a legal check (S-1). A shorter wording would also shrink the strip.
5. **Provisional decisions:**
   - P1: a stale basket image is hidden until regenerated;
   - P2: AI events are server-only;
   - P3: slots without a label show personal photos only, home story blocks included.
   Confirm or change.
6. **Automatic regeneration:** a basket whose contents change regenerates on its own and spends the cap without a click (round 1 F4). Keep it, or wait for « Régénérer »?
7. **Offer detail page:** the caption sits on the photo. On the product detail page it sits under the photo. Same as products, or keep?
8. **`KILO_SECRET_KEY`:**
   - it is an env var only, and without it no key can be saved;
   - should the installer generate it?
   - the AI key is not in backups (S-3).
9. **The three theme presets:** confirm the looks, or ask for changes.
10. **Template distribution:** a novice cannot export the template alone. Choose a downloadable template or a public template repository (decision 6, S-7). Hosting customised sites on the internet waits for M9 (S-6).
11. **Merge:** merge `kilo/storefront-ai` into the working branch `claude/eager-keller-1pi265`, after `kilo/ui-feedback`, once you approve both.
