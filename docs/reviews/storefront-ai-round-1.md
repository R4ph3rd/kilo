# Review: storefront-ai, round 1

- Reviewer: reviewer (opus)
- Branch: kilo/storefront-ai against kilo/ui-feedback (base 9b056c8)
- Commit reviewed: f4d9b8e
- Date: 2026-12-25

## Verdict

CHANGES_REQUESTED

Every gate is green and I reproduced each one. The invariants hold, and key handling, server-only events, migration 0008 and the template guardrails all held up under my probes. There is one MAJOR finding. The human asked for a fix to the « Nos coups de cœur » card spacing. That spacing breaks again as soon as one card in a row has an AI image, and the default demo home shows it (F1).

## Verification run by the reviewer

All commands ran in the worktree at f4d9b8e. Logs are in `/tmp/claude-0/s/073107486196/scratchpad/review/`.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm test` (both PostgreSQL URLs set) | pass | core 812, design-system 714, server-launcher 22, db 531 + 1 skip, server 529, store 80, desktop 574. Matches the test report |
| `vitest run src/ai-images.test.ts --reporter=verbose` (server) | pass | Ran with the `[postgres]` variants, not only `[memory]` |
| `pnpm build` | pass | chunk-size warnings only |
| `uv run pytest` (analytics) | pass | 246 |
| `node --test scripts/*.test.mjs` | pass | 42 / 42 |
| `pnpm site:check` | pass | « le dossier site/ est valide » |
| `node scripts/check-workflows.mjs` | pass | 4 files |
| Playwright desktop (`CI=1`, `PW_CHROMIUM_PATH`, `--trace off`) | pass | 40, including `storefront-ai.spec.ts` against a real server with the fake provider |
| Playwright store (`CI=1`) | pass | 26 (desktop and mobile projects) |
| `cargo check` (src-tauri) | not run | No src-tauri change in this diff; host lacks GTK/WebKit (same as earlier rounds) |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-147 | 4 deps in design-system, frozen install, licences | yes, see F3 | `packages/design-system/package.json`; lockfile adds 16 Radix entries (2 direct + 14 transitive), cva, clsx and 7 non-Radix transitives (all MIT, checked in node_modules) |
| K-DSY-040 | shadcn base layer in `src/ui/`, MIT attribution, tokens only, public API kept | yes | `src/ui/README.md` (upstream commit and licence); no `src/ui` export in `index.ts`; no app imports `@radix-ui`, cva or clsx (grep) |
| K-DSY-040 | « Nos coups de cœur » spacing fixed | **no** (F1) | Probe: 56 px blank band under the photo in 4 of 5 cards when one card has an AI image |
| K-DSY-040 | Empty cart icon centred | yes | Probe at 360 and 390 px: button 48×48, icon centre offset dx=0, dy=0 |
| K-DSY-040 | Dialog behaviour unchanged on the till | yes | `Dialog.test.tsx` focus cases; desktop e2e 40/40 |
| K-PLT-148 | TickerBand and its i18n keys removed | yes | `home.ticker.*` deleted; no `kl-ticker` in DOM (probe, `App.test.tsx`, `App.site.test.tsx`) |
| K-PLT-139 | Event shapes, no key in settings event, precedence, stale rule, replay | yes | `validate.ts` closed field lists; model and provider refuse `AIza`/`sk-` prefixes; mutation probes below |
| K-DSY-038 | `generated` prop, SecretField, GuideSteps, PromptBlock, INDEX/RULES | yes | INDEX rows present; RULES R-C6, R-E4, R-I5 |
| K-DSY-039 | Theme contract, OFL fonts bundled, three presets | yes | RULES section T; `src/fonts/licenses/*-OFL.txt`; `theme.test.ts` |
| K-ANA-012/013 | Golden vectors reproduced by core | yes | `image-prompt.vectors.test.ts`; pytest 246 |
| K-PLT-140 | Adapter over fetch, fake in CI, queue/backoff/cap, manager-only routes, key encrypted, never returned or logged | yes, see F2 | `ai-images.test.ts` (memory and postgres); key header only, `redirect: 'error'`; route-level error handler drops the body |
| K-PLT-141 | Réglages Images IA, status per product, offline | yes | `aiImages.test.tsx`; e2e stops the server and checks the « injoignable » state |
| K-PLT-142 | AI caption on product, basket and offer; `imageGenerated` public | yes | `App.images.test.tsx`, store e2e |
| K-PLT-143 | `site.config.json`, hand-written validator, default config reproduces today's site, fallback | yes | `validate.test.ts`, `App.site.test.tsx`, store e2e « invalid site file » |
| K-PLT-144 | site:check, export, guardrails, allowed vs forbidden change | yes | Own probe on an exported template (below) |
| K-PLT-145/152 | Guide, prompt library from one source | yes | `customise.test.tsx`; desktop imports `scripts/boutique-template/prompts.fr.json` (F5) |
| K-PLT-146/151 | CI site:check, Pages sample theme | yes | `.github/workflows/ci.yml`, check-workflows |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | `ai/server-events.ts` appends to its own `kilo-server` chain under the device lock (seq+1, prevHash, `validateEventShape`). Ingest refuses the three AI types and the reserved device id from devices (tests, memory + postgres). The server audit route reports no blocking item after a generation (`ai-images.test.ts:442-455`). `ai_image_attempts` refuses UPDATE, DELETE and TRUNCATE through triggers |
| 2 | Sale never waits on the network | ok | `aiImages.notify` is fire-and-forget after an accepted push (`app.ts`). Generation is a server-side queue. `useAiImages` is mounted only on the Gestion and Réglages screens, never on the till |
| 3 | Frozen price snapshots | not applicable | No price or label code changed |
| 4 | Scale weight unmodified | not applicable | |
| 5 | Rounding up, margin at or above target | not applicable | Pricing golden vectors regenerate byte-identical (test report). Core pricing tests are green |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | No POS grid change |
| 8 | No out-of-stock product in a top slot | not applicable | |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | Migration 0008 is additive (two new tables, test « only adds its tables and keeps the existing rows » on PostgreSQL). « Retirer la clé » sets `sealed` to NULL in a configuration table. That is a deliberate overwrite of a secret, not business data: no event and no image is deleted. Superseded images stay stored. The prompt holds only sheet data (name, variety, category label, origin, unit, basket contents) |

## Findings

### F1 [MAJOR] One AI image in a row brings back the blank band under the photos of « Nos coups de cœur »

- Where: `packages/design-system/src/styles/storefront.css:385-407` (subgrid row tracks of `.kl-grid > .kl-pcard`, K-DSY-040), combined with `packages/design-system/src/styles/content.css:27-34` (the AI caption sits in `.kl-pcard__media`, K-DSY-038).
- Reproduction: `pnpm --filter @kilo/store build`, then `vite preview --port 4399`, then open `/?demo=1` at 1280×900 and measure every `[data-testid^="product-card-"]` in « Nos coups de cœur ». The demo has one AI image (`p-lentilles`).
- Expected: the human asked for the spacing of these cards to be fixed. The photo and the name should keep the same gap in every card of the row.
- Actual: the caption « Image générée par IA, non contractuelle » makes media row 1 about 40 px taller, and every card in the row inherits that track. In the other four cards the picture ends at y=2114 and the name starts at y=2170, which leaves a 56 px empty band. Without the caption the gap would be 16 px (media bottom 2154 to name 2170). Screenshot: `/tmp/claude-0/s/073107486196/scratchpad/review/featured-1280.png`. This will be the common case once AI images are on, because rows will mix personal photos and generated images. The phone layout (390 px) is not affected, since its cards are single-column rows.
- Not covered by tests: `storefront.test.ts` checks CSS text, and no test measures a row that mixes generated and personal images.

### F2 [MINOR] One daily-cap unit can cost up to four provider calls

- Where: `apps/server/src/ai/service.ts`. `run` reserves one attempt, then `generate` makes up to `MAX_ATTEMPTS = 4` calls, and a timeout (`PROVIDER_TIMEOUT_MS = 90 s`) counts as retryable `provider_error`.
- Expected: the cap bounds cost (plan, « Cost and abuse »).
- Actual: a 429 or a 5xx is usually not billed. A request that timed out after the provider had already produced the image may be billed, though, and it is retried up to three more times while counting once. This is bounded at 4 × cap, so it is not a defect. Document it in the human packet, or stop retrying a timeout.

### F3 [MINOR] The plan omits the non-Radix transitive packages

- Where: `docs/plans/storefront-ai.md:134` (decision 9 says « 14 transitive Radix packages, all MIT »).
- Actual: the lockfile also adds `react-remove-scroll`, `react-remove-scroll-bar`, `react-style-singleton`, `use-callback-ref`, `use-sidecar`, `get-nonce` and `detect-node-es`. All are MIT (checked in node_modules) and all come in through `@radix-ui/react-dialog`. The human packet should list them, since new dependencies are a human gate.

### F4 [MINOR] Stale baskets regenerate automatically: a third trigger, and the queue does not survive a restart

- Where: `service.ts` `trigger()`. Every accepted push queues stale baskets.
- Expected: the K-PLT-140 acceptance criteria say « Generation starts only from a manager request or a product publish ».
- Actual: a basket whose contents changed also regenerates on its own. The plan's risk section (« Baskets are regenerated when their contents change ») and P1 support this, but it does spend the cap without a click. Separately, the in-memory queue and `autoTried` are lost on restart, so a product published just before a restart gets no image until the manager runs « Générer les images manquantes ». This is documented in code only. Both points belong in the human packet.

### F5 [NIT] The desktop bundle imports a file owned by build-agent

- Where: `apps/desktop/src/features/customise/CustomiseSitePanel.tsx:15` imports `../../../../../scripts/boutique-template/prompts.fr.json`.
- Note: this is deliberate (« one source file », K-PLT-145), and the file is data, not code. Any change to that file now also changes the desktop app, so it needs both owners.

### F6 [NIT] Documentation wording and one inline style

- RULES R-T4 says the theme `<style>` reaches « portals (cart drawer, dialogs) ». The base layer uses no Portal (`src/ui/dialog.tsx` header), so the reason is now different.
- `Dialog.tsx`: `style={{ pointerEvents: 'auto' }}` on the scrim. It is not a visual value, but a `kl-scrim` class rule would follow the R-A3 spirit better.

## Fix tasks (when CHANGES_REQUESTED)

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-DSY-042 | design-system-agent | sonnet | F1 | `pnpm --filter @kilo/design-system test && pnpm --filter @kilo/design-system build-storybook`. Add a ProductCard grid story that mixes generated and personal images. In a `Grid` row from `bp-sm`, the gap between the picture and the name must be the same in every card, whether or not a sibling carries the AI caption. Keep the R-C6 visible caption and R-S2b alignment. Update RULES R-S2b if the rule changes |
| K-PLT-153 | frontend-builder | sonnet | F1 (regression guard) | `pnpm --filter @kilo/store e2e`. New case at 1280 px on `/?demo=1`: for each card in « Nos coups de cœur », `name.top - picture.bottom` is equal across the row (±1 px) and is not larger than the gap of a row with no AI image |
| (packet) | orchestrator | n/a | F2, F3, F4 | Add the transitive packages, the retry/timeout cost note and the automatic basket trigger and restart behaviour to the human review packet |

## Probes run

- Precedence mutation (scratch copy of `packages/core`): making a generated image beat a personal one fails 2 tests in `image-prompt.test.ts` (« a personal image beats a generated one, whatever the dates » and « keeps the manager image of an offer over a generated one »).
- Stale-rule mutation: forcing `isGeneratedImageStale` to false fails « derives the prompt inputs and detects stale images ».
- Key handling, by reading the code and the test at `ai-images.test.ts:284-345`. The test captures every console method and the Fastify request log, sends malformed JSON bodies that contain the key, an over-limit body and failing jobs, then asserts the key and its 12-character prefix appear in no log, answer, event or status. The Gemini adapter sends the key in `x-goog-api-key` with `redirect: 'error'` and drops `fetch` causes. `validateAiImageSettings` refuses unknown fields and model or provider names that start with `AIza` or `sk-`, so a key pasted into « Modèle » cannot enter the hash-chained log.
- Empty cart button at 360, 390 and 1280 px: 48×48 and centred on phones. At 1280 px the label « Panier » is shown and the button is wide, as intended.
- Featured cards at 1280 px: name, price and button rows line up across the row. F1 is the leftover gap.
- No horizontal overflow at 360 or 390 px. No `kl-ticker` in the DOM.
- Exported template (`node scripts/export-boutique.mjs` into scratch, then `git init`): the clean `site-check` exits 0. A theme with `brand: #ffff00` exits 1 with a French contrast message (1.07 < 3). `site/extra.js` exits 1 (« fichier non autorisé »). An edit to `dist/index.html` makes `tools/site-guard.mjs` exit 1.
- UI grep on every changed file under `apps/desktop/src` and `apps/store/src` for hex, rgb, px, `style=`, raw `button`, `input`, `select` and `textarea`: no hit. In the design-system diff the only hits are `@media` breakpoints, story SVG fixtures, the CSS custom properties of `ProductCard` and F6.
- Boundaries: each task commit touches only its owner's paths (backend-builder: core, db, server; frontend-builder: desktop src, store; build-agent: scripts, CI, root manifests; design-system-agent: packages/design-system, docs/design-system; analysis-agent: analytics). The one coupling is F5.
- Dependencies: only the four approved direct dependencies were added. Transitives are listed in F3.

## Open questions for the human

- P1, P2 and P3 are provisional decisions by the orchestrator, and the FISCAL note says the server writes its own unsigned `kilo-server` chain for AI events only. Both need your confirmation (already in the plan's packet section).
- Should a stale basket regenerate automatically (spends the cap with no click), or wait for « Régénérer » (F4)?
- The Gemini model id `gemini-2.5-flash-image` and the adapter have never been run against the real API. Someone with a key must run one real generation before real use.
