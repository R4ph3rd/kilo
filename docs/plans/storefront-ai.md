# Plan: Boutique en ligne: AI product images and LLM-guided site customisation

- Slug: storefront-ai
- Date: 2026-12-25
- Branch: kilo/storefront-ai, cut from kilo/ui-feedback. It needs the U6 image precedence and `imageRemoved` work, and it merges after it.
- Status: APPROVED by the human on 2026-12-25 with the default choice for the 9 decisions; decision 9 is amended by the shadcn request below

## Goal

The human's request (2026-12-25), summarised:
- Product images on the online shop must be photorealistic and must match the product sheet. For a basket (« panier »), the image must show what the basket contains.
- When the manager has put no personal photo on a product, Kilo generates a photorealistic image with a generative AI API (Gemini or another). The API key is entered in Réglages.
- A personal photo replaces the generated image automatically.
- Novice users customise their own site with an LLM, outside the app. There is no LLM inside Kilo. Instead, the app guides them step by step through using a repository to install, deploy and change their site: add, change or remove sections, colours and fonts. Ready-made prompts help.
- Changes are limited, so the user has visual freedom without being able to break the site.

The two reference photos the human attached set the house style for generated images: real produce, a light wooden crate or planks, kraft paper bags for bulk goods, warm natural light. The style is copied, never the brand: no logo or text appears in a generated image.

## Spec references

- docs/specs/mvp-spec.md: catalogue and product sheet fields. Invariants 1 (append-only), 2 (offline sale), 10 (no deletion, no personal data).
- docs/plans/m8-storefront.md, decisions D5 (public data), D6 (images) and D8 (no new dependency). Post-MVP checklist items M8-5, M8-6, M8-9, M8-13 and U-2.
- docs/plans/ui-feedback.md, decision U6 (image precedence) and the `imageRemoved` marker (K-PLT-134).
- This is a new surface that is not in the MVP spec; the human's request above is the source.

## Modules involved

- **core:** product image sources (personal or generated), the precedence rule, a pure prompt builder from the product sheet and basket contents, a « stale » rule (the sheet or basket changed after generation), the site config schema and validator, and a colour contrast check.
- **db:** events for generated images and for the generation settings. The API key never enters the event log.
- **server:** a generation service. It uses a provider adapter over plain `fetch` (no SDK) and a background queue with retries and a daily cap. Generated images are stored through the existing image path. The API key is stored encrypted, server-side only.
- **design-system:**
  - an « Image générée par IA » badge and caption;
  - a secret field pattern;
  - a guide stepper and a copyable prompt block;
  - a safe subset of tokens that a site may override (theme).
- **desktop:**
  - Réglages › Boutique › « Images IA »: provider, key, on/off, daily cap, a key test, and « Générer les images manquantes »;
  - a per-product image status in Gestion › Boutique;
  - Réglages › Boutique › « Personnaliser mon site »: the guide and the prompts.
- **store:**
  - the AI label on generated images;
  - sections, theme, fonts and texts rendered from one `site.config.json`.
- **analytics:** golden vectors for the prompt builder, and a small offline review set of prompts for real catalogue items.
- **build and CI:**
  - a `site:check` validator (schema, contrast, allowed files, build);
  - a template export: a standalone boutique repository with only its config folder editable, AGENTS.md / CLAUDE.md guardrails, a PR check and a Pages deployment.

## Tasks

| ID | Module | Owner | Model | Depends on | Acceptance (command or test) |
| --- | --- | --- | --- | --- | --- |
| K-PLT-147 | platform (manifests) | build-agent | haiku | none | `pnpm install --frozen-lockfile && pnpm --filter @kilo/design-system typecheck`. Adds `@radix-ui/react-slot`, `@radix-ui/react-dialog`, `class-variance-authority` and `clsx` to `packages/design-system/package.json` dependencies, lockfile updated, licences (MIT) listed in the report |
| K-DSY-040 | design-system | design-system-agent | sonnet | K-PLT-147 | `pnpm --filter @kilo/design-system test && build-storybook`, then `pnpm --filter @kilo/desktop test` and `pnpm --filter @kilo/store test`. A shadcn/ui base layer in `packages/design-system/src/ui/` (Card, Button, Badge, Sheet, Dialog), ported from shadcn/ui source (MIT, attribution in the folder), Tailwind classes replaced by design-system CSS using tokens only. `ProductCard`, `Button`, `IconButton`, `Badge`, `CartDrawer` and `Dialog` keep their public API and are rebuilt on it. Fixes: the « Nos coups de cœur » card spacing, and the cart icon centred in the header cart button when the cart is empty. INDEX and RULES updated |
| K-PLT-148 | platform (store) | frontend-builder | sonnet | K-DSY-040 | `pnpm --filter @kilo/store test` plus store e2e. The « Vrac · Local · De saison » `TickerBand` is removed from the store home (and its i18n keys). Screenshots of the home at 390 px and 1280 px wide in the report show the featured cards and the empty cart button |
| K-PLT-139 | platform (core, db) | backend-builder | sonnet | none | `pnpm --filter @kilo/core test && pnpm --filter @kilo/db test`. Events `product.image_generated` and `offer.image_generated` carry `{targetId, imageId, provider, model, promptHash, sourceHash}`. Event `storefront.ai_settings_set` carries `{enabled, provider, model, dailyCap}` and no key. Precedence: a personal image always beats a generated one; a generated image shows only when there is no personal image, including after « Retirer la photo ». Pure `buildImagePrompt(sheet \| basket)` and `isGeneratedImageStale`. `effectiveImage` returns `{imageId, generated: boolean}`. Old logs replay unchanged |
| K-DSY-038 | design-system | design-system-agent | sonnet | none | `pnpm --filter @kilo/design-system test && build-storybook`. `ProductImage` gets a `generated` prop (badge plus caption « Image générée par IA, non contractuelle »). `SecretField` (masked, « Clé enregistrée », Remplacer, Retirer; never shows the value). `GuideSteps` (numbered steps). `PromptBlock` (monospace text, « Copier » with feedback). INDEX and RULES updated |
| K-DSY-039 | design-system | design-system-agent | sonnet | none | `pnpm --filter @kilo/design-system test`. A documented theme override contract: the CSS variables a site may override (brand colours, surface tint, radius scale, heading and body font from an allowlist). Everything else is locked. Fonts are bundled as OFL files (no npm dependency). A story shows three themes |
| K-ANA-012 | analytics | analysis-agent | sonnet | K-PLT-139 contract (in brief) | `cd analytics && uv run pytest`. Golden vectors in `analytics/fixtures/image_prompts.json`: products (bulk, weighed produce, packaged) and baskets. The core prompt builder reproduces them. A review sheet of 30 prompts from the pilot catalogue for the human |
| K-PLT-140 | platform (server) | backend-builder | sonnet | K-PLT-139 | `pnpm --filter @kilo/server test`, with PostgreSQL. A provider adapter interface plus a Gemini adapter over `fetch`; the default model is chosen by the human. A fake provider is used in tests: CI makes no real calls. A queue with retry and backoff and a daily cap. The result is stored as a storefront image with an append-only `*.image_generated` event. Manager-only routes save, test and remove the key. The key is encrypted at rest with a server secret and never returned or logged. Generation starts only from a manager request or a product publish |
| K-PLT-141 | platform (desktop) | frontend-builder | sonnet | K-PLT-139, K-PLT-140, K-DSY-038 | `pnpm --filter @kilo/desktop test`, plus e2e `storefront-ai.spec.ts` with a fake provider. Réglages › Boutique › « Images IA ». Gestion › Boutique shows each product's image status (Photo perso / Image IA / En attente / Erreur / À régénérer), with « Régénérer ». A basket image is flagged « À régénérer » when its contents change. Everything works offline: requests wait for the server, and a sale never waits |
| K-PLT-142 | platform (store) | frontend-builder | sonnet | K-PLT-139, K-DSY-038 | `pnpm --filter @kilo/store test`, plus store e2e. A generated image shows the AI caption on the product, basket and offer pages. The public API exposes `imageGenerated`. A personal photo replaces the generated one with no caption |
| K-PLT-143 | platform (store) | frontend-builder | sonnet | K-DSY-039, K-PLT-142 | `pnpm --filter @kilo/store test`. `site.config.json`, with its JSON schema in `apps/store/src/site/` (moved from packages/core by the orchestrator to keep one owner) and a hand-written validator (no ajv). It holds: sections from a fixed catalogue (hero, banners, offers and baskets, categories, featured products, text block, hours and access, footer), their order and options, the theme within the K-DSY-039 subset, texts and the logo. The store renders entirely from it, and the default config reproduces today's site. An invalid config makes the store fall back to the default and shows a clear error in dev |
| K-PLT-144 | platform (scripts, CI) | build-agent | sonnet | K-PLT-143 | `node --test scripts/*.test.mjs`. `pnpm site:check` validates the schema, colour contrast (WCAG AA), image sizes, the allowed file list and the build. `scripts/export-boutique.mjs` writes a standalone template containing:<br>• the prebuilt store and `site/` (config, images, texts);<br>• `AGENTS.md` and `CLAUDE.md` with the guardrails « edit only `site/`; run `site:check` before committing »;<br>• `.github/workflows`: check on PR and push, deploy to GitHub Pages;<br>• a check that fails if files outside `site/` change.<br>A test exports the template, edits `site/`, and checks that an allowed change passes and a forbidden change fails |
| K-PLT-145 | platform (desktop) | frontend-builder | sonnet | K-DSY-038, K-PLT-144 | `pnpm --filter @kilo/desktop test`. Réglages › Boutique › « Personnaliser mon site » has a French guide in steps: get the template, open it with an LLM tool, deploy, connect to the Kilo server. A prompt library uses `PromptBlock`: install, deploy, change colours, change fonts, add, move or remove a section, change texts and logo, preview, undo a change, and « vérifier avant de publier ». The prompts are versioned with the template (one source file) |
| K-PLT-146 | platform (CI) | build-agent | sonnet (prompt library content added) | K-PLT-144 | `node scripts/check-workflows.mjs`. A CI job runs `site:check` on the default config. The Pages test build (K-PLT-137) includes a sample customised theme at `/store/` |

## Waves

0. **Store fixes and shadcn base layer (human request):** K-PLT-147, then K-DSY-040, then K-PLT-148. K-PLT-139 and K-ANA-012 run alongside.
1. **Contracts and components:** K-PLT-139, K-DSY-038, K-DSY-039, K-ANA-012 (golden vectors from the brief's contract).
2. **Implementation, in parallel:** K-PLT-140, K-PLT-142, K-PLT-143.
3. **Integration:** K-PLT-141 (after K-PLT-140) and K-PLT-144 (after K-PLT-143).
4. **Guide and CI:** K-PLT-145, K-PLT-146.
5. `/test`, then the review loop until APPROVE, then the human review packet.

The AI images track (waves 1–3) is usable on its own on the store LAN. The customisation track needs the hosting decision below before it is useful on the public internet.

## Working rules (every brief refers to these)

- Setup in your worktree: `git fetch origin kilo/storefront-ai && git switch -C $(git branch --show-current) origin/kilo/storefront-ai`, then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md first. UI work: `docs/modules/design-system.md`, `docs/design-system/RULES.md`, `docs/design-system/INDEX.md` first, and the skill rule below. Only indexed components and tokens in app code. A missing component is an escalation, never a local copy.
- i18n keys are additive, except keys your task explicitly removes.
- No new dependency beyond decision 9 (escalate). No edit outside the owned paths.
- Tests: `pnpm --filter <pkg> test`, `pnpm --filter <pkg> typecheck`, `pnpm lint`, prettier on touched files. PostgreSQL tests need `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test` and `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`. Playwright: `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`, a config copy outside the repo on a free port, `reuseExistingServer: false`. Never `playwright install`.
- Fiscal and security questions do not block: placeholder, listed in the report.
- Commit `K-<MOD>-<NNN>: <summary>` with trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEZfT5atLX8PxwSLJCg`. Add files by name, never `git add -A`. Never push. Never write outside your worktree.
- Report in `docs/harness/templates/agent-report.md` format, with the commit hash.

## Risks and assumptions

- **Cost and abuse.** Image APIs are paid per image. A daily cap (default 50), manual generation or generation on publish only, and no regeneration loop keep cost bounded. The store pays and owns the key.
- **Truthfulness of images.** A photorealistic image can mislead a customer about what they buy. Every generated image is labelled. Baskets are regenerated when their contents change. Prompts forbid text, logos, brands and people. The manager reviews and can replace any image.
- **Data sent to the provider.** Only product sheet data (name, variety, category, origin, unit, basket contents) is sent. No customer data is sent (invariant 10).
- **Secrets.** The key is stored on the server only, encrypted with a server secret from the environment. It is never in the event log (the log is synced and hash-chained), never sent back to a device, and never logged. This is a security placeholder to review before internet exposure.
- **Offline.** Generation is asynchronous and server-side. The till and sales never wait for it (invariant 2).
- **Append-only.** A generated image never deletes anything. Superseded images stay stored (M8-10, retention open).
- **Provider drift.** Model names and APIs change. The adapter interface isolates them, and the model is a setting.
- **Novice customisation.** An LLM can edit anything in a repository. The guardrails are layered:
  1. Only `site/` is meant to be edited, and AGENTS.md says so.
  2. CI fails on changes outside `site/`.
  3. A schema and a closed section catalogue apply.
  4. Theme tokens are a closed subset.
  5. A contrast check runs.
  6. Every change goes through a PR or a preview, and is undone by reverting the commit.
  This limits damage. It does not stop someone determined to edit the template's own code, which is their own fork.
- **Hosting.** A site deployed outside the shop (GitHub Pages) calls the Kilo server API over the internet. That needs public reachability, https, CORS origins and rate limits (M8-5, M8-9, M9). Until then, a customised site runs in demo mode or on the LAN.
- **Reference photos.** The two attached photos show another store's brand (« Graines d'ici »). They are used as a style reference only and are not shipped.

## Decisions needed from the human

1. **Image provider and model.**
   - Options: Google Gemini (image generation model), OpenAI (image model), or another.
   - Default: Gemini, behind an adapter so the provider can change later.
2. **Key storage.**
   - Default: on the Kilo server, encrypted, write-only from Réglages (it can be replaced or removed, never shown back).
   - Alternative: on each device (key copied everywhere, generation impossible from the mobile app).
3. **AI label on the public site.**
   - Default: always shown, « Image générée par IA, non contractuelle ».
   - Why: consumer protection against misleading presentation, and the EU AI Act transparency rules for AI-generated images. Legal check to confirm. Placeholder item S-1.
4. **Precedence.**
   - Default: a personal photo (manager upload or phone photo) always wins over a generated image, whatever their dates. Removing the personal photo shows the generated image again. A new generated image never replaces a personal photo.
   - This extends U6, which is still waiting for your confirmation (packet `docs/reviews/ui-feedback-human-packet.md`).
5. **When to generate.**
   - Default: when a product without a photo is published online, plus the manual buttons. Never for unpublished products. Cap of 50 images a day.
6. **Template home.**
   - Default: the template lives in this repository and is produced by `scripts/export-boutique.mjs`.
   - Alternative: a separate public template repository that you create on GitHub (I can't create it without your request). Users then click « Use this template ».
7. **Hosting of customised sites.** Opening the Kilo server to the internet is part of M9.
   - Default order: build both tracks now. The customised site is usable in demo mode or on the LAN until M9 hosting lands.
8. **Fonts.**
   - Default: bundle a short allowlist of open-licence (OFL) font files in the design system, with no external font service and no npm dependency.
9. **New dependencies.**
   - `fetch` for the provider, a hand-written validator instead of ajv.
   - Amended on 2026-12-25 by the human request « réutilise des composants shadcn ui autant que possible »: `@radix-ui/react-slot`, `@radix-ui/react-dialog`, `class-variance-authority` (Apache-2.0) and `clsx` in `packages/design-system` (K-PLT-147, DONE: Radix and clsx MIT, 14 transitive Radix packages, all MIT). No Tailwind, no `tailwind-merge`. Any other dependency comes back to you.

## Definition of done

- All tasks DONE and verified.
- CI makes no real AI calls. A fake provider covers the flows end to end.
- `/test` green, including the golden vectors and `site:check`.
- `/review` APPROVE.
- Human review packet written, with the prompt review sheet (K-ANA-012) and a sample customised theme to try.

## Skill ui-ux-pro-max (human request, 2026-12-25)

The human asked for the skills of `nextlevelbuilder/ui-ux-pro-max-skill`. Only `ui-ux-pro-max` is installed, in `.claude/skills/ui-ux-pro-max/`. It is taken from upstream commit 7ecc21c under the MIT licence. It runs locally: Python standard library, CSV data, no network and no shell calls.

The other skills in that repository are not installed:
- `ui-styling` imposes shadcn and Tailwind, which conflicts with "the Kilo design system is the only source of UI".
- `design` and `banner-design` call paid external image APIs.
- `design-system` duplicates our own design system.
- `brand` and `slides` are off-topic here.

Rule for every UI task in this plan (K-DSY-038, K-DSY-039, K-PLT-141, K-PLT-142, K-PLT-143, K-PLT-145):
- Consult the skill for guidance on style direction, palettes, font pairings, UX checks and the pre-delivery checklist. Use queries such as `python3 -I .claude/skills/ui-ux-pro-max/scripts/search.py "<query>" --design-system` or `--domain ux`.
- The Kilo rules always win. Its hex colours become tokens. Its Google Fonts become bundled OFL files: no CDN, no `@import`. Its Tailwind advice is ignored. shadcn is now used as described in « shadcn/ui base layer » below.
- K-DSY-039 uses it to propose three theme presets that pass contrast checks: « épicerie vrac », « primeur » and « bio nature ».
- The reviewer may use its checklist as a second opinion. It never replaces RULES.md.

## shadcn/ui base layer (human request, 2026-12-25)

The human asked: « Réutilise des composants shadcn ui autant que possible (et ajoute le css pour styler avec notre design system par dessus) pour réutiliser leurs logics et comps de base. »

- shadcn/ui is copied source, not a package. Its components are taken from upstream (MIT), with their structure and Radix logic (focus trap, Escape, portals, `asChild`), and live in `packages/design-system/src/ui/`.
- Styling: Tailwind utility classes are replaced by design-system CSS classes that use tokens only. Tailwind is not added. RULES.md keeps applying: screens still import only indexed components from `@kilo/design-system`, never `src/ui/` directly.
- This iteration covers the components the storefront uses: Card, Button, Badge, Sheet (cart drawer) and Dialog. Other components (Tabs, Select, Checkbox, SegmentedControl, Progress, Tooltip) move to the same base in a later task, each with its Radix package as a new dependency for the human to approve.
- `Dialog` is shared with the desktop till: blocking and information modes, focus return and Escape behaviour stay identical, and the desktop tests and e2e stay green.

## Decisions by the orchestrator (provisional, for the human)

- P1, stale basket image (from K-PLT-139): a generated basket image whose contents changed is hidden from the public site until regenerated; the store shows its illustration meanwhile. Reason: images must stay truthful. Alternative: keep showing it with the AI caption until regenerated.
- P2, server-only AI events (from K-PLT-139): devices cannot push `*.image_generated` or `storefront.ai_settings_set`; the server writes them.

## Follow-up K-PLT-149 (after K-PLT-140 merges)

backend-builder, sonnet. From the K-ANA-012 report:
- add `packages/core/src/storefront/image-prompt.vectors.test.ts` reading `analytics/fixtures/image_prompts.json` (exact test text in the K-ANA-012 report, copied into the brief);
- `productImageInput` and `basketImageInput` send the readable French category label, not the internal slug (`legumineuses_pk`); the vectors stay valid since only callers change;
- the invisible characters U+00AD and U+2066–U+2069 are kept today in core and in the reference: collapsing them needs core and analytics to change together (a K-ANA follow-up regenerates the vectors). Orchestrator choice: collapse them, in K-PLT-149 plus K-ANA-013.
- P3, picture slots without an AI label (from K-DSY-038): `CartLine`, `CategoryTile`, `PlateCluster`, `HeroBanner` and `BrandHero` show personal photos only; with no personal photo they show the illustration. Only `ProductImage`, `ProductCard` and `OfferCard` (which carry the label) show generated images. Keeps decision 3 « always labelled » true.

## For the human review packet (collected during the build)

- FISCAL (K-PLT-140): the server writes AI events on its own hash chain (device `kilo-server`, unsigned, AI events only); ingest refuses them from devices. No ticket, closure or archive code changed. To confirm.
- BLOCKING before real use (K-PLT-140): the Gemini adapter has never called the real API. Model id `gemini-2.5-flash-image` is a provisional default from memory. Someone with a key sets the model and runs one real generation (check JPEG output and the 2 MB limit).
- `KILO_SECRET_KEY` (key encryption) is an env var only: without it no key can be saved. Option: the installer generates it.
- P1 nuance: a stale basket image leaves the public API but `/v1/public/images/:id` still serves it to whoever has the id.
- Migration 0008 is additive (two tables, no data change).
- The AI key and attempt counts are not in the backup: re-enter the key after a restore.
- Picked P3 extension: home story blocks show personal photos only.
- Follow-ups from K-PLT-149 (not scheduled yet): the public storefront and the desktop category lists show raw category slugs (`legumineuses_pk`); `categoryLabel` in core can fix both. The K-ANA-012 review sheet still shows slugs: regenerate it with the labels.
- K-DSY-041 (design-system-agent, sonnet) added after K-PLT-143: long words in BrandHero and SectionIntro, StoreHeader logo slot, OfferCard row tracks, IconButton primary, Home story spacing.
- K-PLT-150 (frontend-builder, after K-DSY-041): store image paths allow avif and refuse svg (catalogue IMAGE_PATTERN, validate.ts message, schema), adopt the StoreHeader logo slot, store category names through `categoryLabel` where the store renders them.

## Review round 1 fixes (docs/reviews/storefront-ai-round-1.md)

| Task | Owner | Model | Closes | Acceptance |
| --- | --- | --- | --- | --- |
| K-DSY-042 | design-system-agent | sonnet | F1 (MAJOR), F6 (NIT) | `pnpm --filter @kilo/design-system test && build-storybook`: in a row mixing generated and personal images, every card has the same picture-to-name gap as a row without captions (AI caption still visible, rows still aligned); a story for the mixed row; R-T4 no longer mentions portals; no inline style on the Dialog scrim |
| K-PLT-153 | frontend-builder | sonnet | F1 (regression test), after K-DSY-042 | `pnpm --filter @kilo/store e2e`: at 1280 px on `/?demo=1`, the picture-to-name gap is equal (±2 px) across the featured row |

F2, F3, F4 and F5 go to the human packet.

## Review round 2 fixes (docs/reviews/storefront-ai-round-2.md)

| Task | Owner | Model | Closes | Acceptance |
| --- | --- | --- | --- | --- |
| K-DSY-043 | design-system-agent | sonnet | F1 (MAJOR) | `pnpm --filter @kilo/design-system test && pnpm --filter @kilo/design-system build-storybook`: from `bp-sm`, the `OfferCard` AI caption adds no height to the row's picture track and stays visible; an `OfferCard` story mixing AI and personal photos; INDEX `OfferCard` row updated; R-S2b stays true. Also audit every other component that can show the AI caption in a shared-row grid and report it |
| K-PLT-154 | frontend-builder | sonnet | F1 regression guard, after K-DSY-043 | `CI=1 pnpm --filter @kilo/store e2e`: at 1280 px on `/?demo=1`, offer title top minus picture bottom equal (±2 px) across the offers row and at most 24 px; the case fails when the caption is back in the flow |

F2 (caption strip covers 44 of 167 px at 1280 px) goes to the human packet.

## K-DSY-043 audit (recorded by the orchestrator from the K-DSY-043 report and review round 3)

AI caption render paths: `ProductCard` and `OfferCard` (shared-row grids, both fixed by K-DSY-042 / K-DSY-043); store `Product.tsx` (`ProductDetail`, single image) and offer detail page (single `OfferCard`, strip from 480 px); desktop `ImagePicker` (single image); desktop products and offers tables (status cells only). `CategoryTile`, `HeroBanner`, `BrandHero`, `StoryBlock`, `ProductTile` never receive a generated image (P3).

## Human decision 2026-12-27: no AI label on photos

« Ne pas mettre de mentions IA sur les photos, ce serait trop lourd visuellement. Mettre uniquement dans les mentions juridiques. »
- Replaces decision 3. The store shows no badge and no caption on any picture. A « Mentions légales » page, linked from the footer, says that some product photos are generated by AI and are not contractual.
- P3 is lifted, because its only reason was the label: generated images may appear in every slot where a personal photo can (plates, category tiles, story blocks, cart lines). A personal photo still always wins (decision 4).
- The design-system `generated` props and caption styles stay available (unused by the store). The desktop Gestion screens keep their « Image IA » status, which managers need.
- Legal check S-1 now covers « mention in the legal page only ».

| Task | Owner | Model | Acceptance |
| --- | --- | --- | --- |
| K-PLT-155 | frontend-builder | sonnet | `pnpm --filter @kilo/store test`, typecheck, lint, store e2e: no « Image IA » badge or caption anywhere in the store; a « Mentions légales » route linked from the StoreFooter legal slot with the store identity from the storefront data and the AI image sentence; P3 removed (generated images allowed in every image slot, personal photo still wins); the two row-gap e2e cases keep their ≤ 24 px gap check but no longer require an « Image IA » card (they assert a generated card is present through demo data instead) |

K-PLT-155 merged (99c4a44, merge 7feb087). Follow-ups from its report:

| Task | Owner | Model | Acceptance |
| --- | --- | --- | --- |
| K-DSY-045 | design-system-agent | haiku | RULES.md R-C6, R-S2b and INDEX say that the store shows no AI label on pictures (human decision 2026-12-27, the « Mentions légales » page carries the mention); the manager screens still show the AI status. `pnpm --filter @kilo/design-system test` green |
| K-PLT-156b | frontend-builder | haiku | desktop `fr.ts` key at line ~1804 (Images IA panel help) no longer says the image is always labelled; it says the shop's « Mentions légales » page says some photos are AI-generated. `pnpm --filter @kilo/desktop test` green |

Deferred (backlog): a footer variant holding only legal links, for when the site hides the footer (the store uses a ghost Button there today). Legal check S-1 also covers the « mentions légales » content (publisher, SIRET, host are not in the storefront data).
