# Review: figma-storybook, round 1

- Reviewer: reviewer (opus)
- Branch: `kilo/figma-storybook` against `origin/main` (merge base 49da328)
- Commit reviewed: 533eec0
- Date: 2026-12-29

## Verdict

REQUEST_CHANGES

The Storybook route (K-PLT-150) is sound and its packaging works. It is ready apart from process notes. The Figma plugin (K-DSY-038) uses the plugin API correctly and regenerates deterministically on the same day. Two problems block approval. Every generated component is wrapped in a 992 px wide frame filled with the Storybook background (F1). A re-run in a page-limited file fails (F2).

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | lockfile and root manifest unchanged by the branch |
| `pnpm lint` | pass | |
| `pnpm -r typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm -r test` (PostgreSQL env set) | pass | core 771, design-system 715 (110 files incl. the 4 figma test files), db 544 (+1 skipped), server 525 (+2 skipped), store 47, desktop 581, server-launcher 22 |
| `node --test scripts/*.test.mjs` (PostgreSQL) | pass | 37/37. Storybook was not built in the tree, so only the « absent » branch of the new package assertions ran. The « present » branch was probed by hand (see Probes). |
| `pnpm --filter @kilo/design-system figma` then `git diff --exit-code` | pass | identical output: 98 components, 657 variants, 6047 unique layers, 69 distinct écarts (5426 occurrences), 0 skipped. Same calendar day only (see F6). |
| store Playwright suite (`PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`, `CI=1`) | pass | 28/28, desktop and mobile |
| `uv run pytest` | not run | no analytics change in this iteration |

Agent counts reproduced from `kilo-ds.json`: 118 variables in 7 collections, 58 styles (11 text, 39 paint, 4 effect, 4 grid), 98 component sets, 657 variants, 69 distinct écarts with 57 typography entries for 2926 occurrences. The plugin's final log line counts something else: « 2751 valeurs non liées » on the fake run. See F9.

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-DSY-038 | Variables from tokens.json (Couleurs Clair/Sombre, spacing, radius, sizes, touch, typography, breakpoints), slash names, descriptions | yes | `plugin.test.mjs` « matches tokens.json », « creates every variable and style » |
| K-DSY-038 | Text, paint (bound), effect and grid styles | yes | same test. Paint binding asserted on `PAINT[0]`. |
| K-DSY-038 | Pages: cover, Tokens, one per INDEX.md section | yes | test « lays out the cover… » |
| K-DSY-038 | One component set per exported component, variants as `prop=value` | partly | 98/98 sets built. Each variant is the story decorator, not the component (F1). |
| K-DSY-038 | Values bound when equal to a token, the rest listed in « Écarts » | yes | matcher is strict and honest (see the Écarts analysis). The labels hide some causes (F4). |
| K-DSY-038 | Safe re-runs, ask before replacing own pages, never delete others | partly | works with unlimited pages. Fails with the page limit (F2). |
| K-DSY-038 | `pnpm --filter @kilo/design-system figma` regenerates | yes | reproduced, identical |
| K-DSY-038 | Fake-API headless test, unit tests for mapping, matcher, variants, serializer | yes | read and run |
| K-DSY-038 | FIGMA.md for a non-developer | partly | F7 |
| K-PLT-150 | `/storybook/` served like `/boutique/`, `KILO_STORYBOOK_DIR`, 404 when absent | yes | `static-storybook.test.ts`, real-build probe |
| K-PLT-150 | Relaxed CSP scoped to `/storybook/*` | n/a | the server sends no CSP for either site. Documented in `docs/modules/platform.md`. |
| K-PLT-150 | Packaged, Dockerfile and release build it, smoke requires it | yes | diff read. Probe of the built server. |
| K-PLT-150 | `KILO_STORYBOOK=0` switch, docs marked « Décision provisoire » | yes | test « is hidden by KILO_STORYBOOK=0 », both hosting guides |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | not applicable | no business write path touched |
| 2 | Sale never waits on the network | not applicable | no client change. The plugin declares `networkAccess: none`. |
| 3 | Frozen price snapshots | not applicable | |
| 4 | Scale weight unmodified | not applicable | |
| 5 | Rounding up, margin at or above target | not applicable | |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | stories only, no grid logic change |
| 8 | No out-of-stock product in a top slot | not applicable | |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | No deletion path in the app. The plugin removes only pages tagged with its own plugin data. The public Storybook holds placeholder contacts only (`0600000000`, `client@exemple.test`, `a@b.test`). |

## Figma plugin API check (from knowledge of the real API, Figma not runnable here)

- `figma.variables.setBoundVariableForPaint` returns a new paint, and the return value is used everywhere: `code.src.js:168`, `:344`. Correct.
- `loadFontAsync` runs before `fontName`, `characters` and `fontSize` are set: `font()` at `:50`, used before every text mutation at `:191`, `:307-309` and `:400-402`. Text styles are applied with `setTextStyleIdAsync` after their font is loaded. Correct.
- `combineAsVariants(nodes, target.page)` runs after every component is appended to that page (`:551-555`). Names are `prop=value, prop=value`, `=` and `,` are stripped by `clean()`, and no variant name repeats (checked over the 98 sets). One value contains `/` (`TicketPanel story=POS/Ticket swipe`), which is harmless.
- Mode limits: only 2 modes are needed. A failing `addMode` is caught (Starter has 1 mode) and replaced by a « Couleurs (Sombre) » collection. Paid plans allow far more than 2.
- `createNodeFromSvg` is synchronous and gets self-contained markup: `xmlns` set, no `currentColor`, `url()` or `var()` (checked over the 300 SVGs), at most 4.2 KB each. Recolouring matches `#rrggbb` keys that `Math.round(v*255)` rebuilds exactly.
- Dynamic page: it uses `getLocal*StylesAsync`, `getLocalVariable*Async`, `setEffectStyleIdAsync`, `setTextStyleIdAsync` and `setCurrentPageAsync`. No synchronous `*StyleId =` setters, no `figma.currentPage =`. Pages it creates are loaded. Moving components from the current page to a created page with `appendChild` is allowed.
- Manifest: `api 1.0.0`, `editorType ["figma"]`, `documentAccess "dynamic-page"`, `networkAccess.allowedDomains ["none"]`, local `id`, and `ui`. All valid for a development plugin.
- `layoutPositioning = 'ABSOLUTE'` is set only after `appendChild` into an auto-layout parent. Axis enums emitted: primary `MIN/CENTER/SPACE_BETWEEN`, counter `MIN/CENTER/MAX`. Text align and decoration values are valid. Bindable fields used (`width`, `height`, `itemSpacing`, `counterAxisSpacing`, `padding*`, `*Radius`) are all real bindable fields.
- The embedded `code.js` is 1.14 MB. No documented size limit applies to development plugins, and about 14 k layers are created in batches with `setTimeout` yields. Low risk.
- Nothing found that is likely to throw in real Figma on a first run in a file with unlimited pages. The remaining risks are fonts (handled by fallback) and the page-limit re-run (F2).

## Écarts analysis (typography, 57 distinct, 2926 occurrences)

The matcher (`lib/tokens.mjs:238`) requires family, size, weight, line height (±0.5 px) and letter spacing (±0.1 px) to equal one of the 11 roles of `tokens.json`. I sorted the 2926 occurrences:

- 720 (25 %) match a role on family, size and weight but take the body line height of 24 px. For example `.kl-btn`, `.kl-chip` and `.kl-seg button` set `font-size: var(--text-size-label); font-weight: 600` and inherit `line-height: 24px` from `body`, while `Text/label` is 15/20. The design system really is off-token here: the CSS uses the size token without the role.
- 8 differ only in letter spacing: storefront headings add `-0.01em` to `-0.04em`. One example is `Bricolage Grotesque 112/100 800` in BrandHero, which looks identical to `display-hero-lg` in the report (F4).
- 22 are fractional sizes of the printed labels (scaled previews). These are expected.
- 2176 combine a token size with a weight outside the role (Figtree 16 at 600 or 700, where body is 400), or use the `--text-size-legacy-*` sizes (13, 17, 20, 24, 26, 52, 88). `tokens.css` documents those legacy sizes as off-scale, kept on purpose under R-M1.

Conclusion: the matcher is not too strict. The system really is mostly off-token for typography. The output still loses information that Figma could keep. See F3 for the fix: property-level typography bindings.

Stroke widths make up 1317 of the 5426 occurrences because `tokens.json` has no border-width token. That is expected and inflates the headline number (F9).

## Findings

### F1 [MAJOR] Every component is wrapped in the Storybook decorator: 992 px wide, filled with `bg`

- Where: `packages/design-system/figma/generate.mjs:129` (`walk(document.querySelector('#storybook-root'))`), `packages/design-system/figma/lib/serialize.mjs:226-247` (the root bounds come from the root's children, and the only child is the decorator `<div data-theme style="background: var(--bg)">` from `.storybook/preview.tsx`)
- Reproduction: `node -e 'const d=require("./packages/design-system/figma/kilo-ds.json"); console.log(d.components.filter(c=>d.nodes[c.variants[0].node].w>=990).length)'` prints 97 of 98. Button variant tree: `story 992x48 > div 992x48 f=bg hv=size-touch > kl-btn 141x48 …`. Icon is 992x31 and Checkbox 992x48.
- Expected: each variant is the component's own box (Button 141x48), so that an instance can be placed in a mock-up. The brief says « Each instance is built as editable Figma layers ».
- Actual: an instance of Button, Icon or Chip is a full-width cream band with the component at its left edge. The `div` height is also bound to `size-touch`. No test asserts the size of a variant.
- Owner: design-system-agent. Fix: serialize from the decorator's children, treating `#storybook-root > [data-theme]` as the host. Keep the full width only for `layout: 'fullscreen'` stories or for layout components whose root really is full width. Add a test asserting that the Button `md` variant width is below 400 and that no variant root carries the `bg` fill.

### F2 [MAJOR] A re-run fails in a file that limits pages (Figma Starter)

- Where: `packages/design-system/figma/plugin/code.src.js:383-396` and `:597-614`. New pages are created before the previous own pages are removed, and `createPage` rethrows when no page has been created yet in this run.
- Reproduction (fake API, outside the repo): `runPlugin(createFakeFigma({ maxModes: 1, maxPages: 3 }))` gives « Terminé : 98 composants… ». A second `runPlugin` on the same fake ends with `Erreur : fake figma: page limit`. Pages stay `Page 1, Couverture, Tokens`, while variables and styles were already updated.
- Expected: FIGMA.md « Mettre à jour… relancez le plugin dans le même fichier ». The plugin's own page-limit fallback suggests that limited files are supported.
- Actual: the first run works and every later run fails, so a free-plan user cannot update the file. Variables and styles are rewritten, then the run aborts.
- Owner: design-system-agent. Fix: when own pages exist and the replacement is confirmed, reuse them: clear their children and rename them in order, and create only the missing pages. Alternatively, remove them before creating new ones while keeping at least one page. Extend the « Starter limits » test to run twice and assert that the second run ends with « Terminé ».

### F3 [MINOR] Text that misses a full role is left with no token link at all

- Where: `packages/design-system/figma/lib/model.mjs:124-131`, `plugin/code.src.js:305-313`
- Scenario: Button and Chip labels are Figtree 15 at 600, the size and weight of `Text/label`, but with a 24 px line height. In Figma they become raw text with no variable. The designer cannot see that they belong to the label role.
- Fix (owner design-system-agent): when no text style matches, bind `fontSize` (and `lineHeight` or `fontWeight` when each equals a token) to the « Typographie » variables with `text.setBoundVariable('fontSize', v)`. Report the écart as « style incomplet » and name the nearest role. A separate question for the human and design-system-agent: should the 24 px inherited line height be fixed in the CSS? That is a visual change and out of scope here.

### F4 [MINOR] Écart labels omit letter spacing and italic, and italic is not captured

- Where: `lib/model.mjs:126` (label `family size/lh weight` only), `lib/serialize.mjs:22-67` (`KEYS` lacks `fontStyle`)
- Scenario: the cover lists `Bricolage Grotesque 112/100 800`, which looks exactly like `display-hero-lg`, so a reader concludes that the matcher is broken (the real cause is `letter-spacing: -0.04em`). TickerBand (`font-style: italic`) comes out upright in Figma.
- Fix (owner design-system-agent): add letter spacing (in em) and style to the label, serialize `fontStyle`, and choose the italic face in `pickFont`.

### F5 [MINOR] 1.5 px borders come out as 1 px and padding loses its token when a border is present

- Where: `lib/model.mjs:58-70` and `:213-218`
- Scenario: `.kl-btn` and `.kl-chip` declare `border: 1.5px`, but Chromium's computed value is `1px`, at both DPR 1 and 2 (probed). The Figma stroke is 1 px. Separately, padding is emitted as padding plus border (21 px), so `space-5` is not bound.
- Fix (owner design-system-agent): set `strokesIncludedInLayout = true` on auto-layout frames, emit the declared padding so that the token binds, and list « traits arrondis par le navigateur » under FIGMA.md « Limites ».

### F6 [MINOR] Regeneration is deterministic only within the same day

- Where: `packages/design-system/figma/generate.mjs:261` (`date: new Date()…`), embedded in `kilo-ds.json` and `code.js`
- Scenario: running `pnpm --filter @kilo/design-system figma` on another day with no design change produces a diff in both 1–2 MB generated files. The « regenerates identically » check then fails, and reviews get noise.
- Fix (owner design-system-agent): take the date from the last commit that touched the inputs (`git log -1 --format=%cs -- packages/design-system/src docs/design-system/INDEX.md`), or accept `--date`. Keep the version as is.

### F7 [MINOR] FIGMA.md gaps for a non-developer

- Where: `docs/design-system/FIGMA.md:10-11`
- Step 3 « Récupérez le dépôt à jour » gives no means. A non-developer needs « GitHub, Code, Download ZIP » (or a release asset), then the path to `manifest.json` inside the unzipped folder.
- Step 2 points to `src/fonts/*.woff2`. Windows and macOS do not install WOFF2 as system fonts. Say that Figma already offers both families from Google Fonts, and give the Google Fonts download for desktop installation.
- The final count « valeurs non liées » differs from the cover and `kilo-ds.json` totals (F9). Say what it counts.
- Owner: design-system-agent.

### F8 [MAJOR] Boundary: the orchestrator edited `deploy/compose.yaml` and `docs/pilot/hosting.md` (commit c2ebd61)

- Where: `deploy/compose.yaml:49-50`, `docs/pilot/hosting.md:57-59`
- The orchestrator owns only `docs/plans/` and `docs/harness/STATUS.md` (CLAUDE.md, roster). The change is correct and needed: without it `KILO_STORYBOOK` in `deploy/.env` never reaches the container. Still, it is product configuration written by the orchestrator.
- Fix: no code change. The human ratifies the commit, or build-agent re-applies it under a K-PLT task. Related: K-DSY-038 edited `packages/design-system/package.json` (a manifest, build-agent's path) to add the `figma` script that its brief asked for. That is covered by the brief, so I am noting it, not filing it.

### F9 [NIT] Two different « écart » totals

- `kilo-ds.json` counts 5426 occurrences per rendered DOM node, stroke widths included. The plugin log counts the unbound properties it actually writes, 2751 on the fake run, with no stroke widths. Name them differently, for example « écarts relevés » and « propriétés non liées », or align them.

### F10 [NIT] Smaller points

- `code.src.js:3` says « Plain ES2017 », but `:77` uses optional catch binding (ES2019). Real Figma parses it. Fix the comment, or add the syntax to the `avoids syntax` test.
- `lib/variants.mjs:3` imports `typescript`, and `generate.mjs:10-11` imports `@playwright/test` and `prettier`. None of them is declared in `packages/design-system/package.json`. They resolve through the root `node_modules`. Declaring them as workspace devDependencies at the existing root versions would be a manifest change, not a new dependency.
- The cover and the descriptions carry `/storybook/` without a host, so the links are not clickable in Figma. Accept a `--storybook-url https://<domaine>/storybook/` option.
- `KILO_STORYBOOK=off` or `non` stops the whole server with an English stack trace (`app.ts:226`). Failing closed is defensible for a public-exposure switch. A French one-line message would help on Hostinger.
- `release.yml` Archive step checks `store/index.html` in the three archives but not `storybook/index.html`. The smoke test covers it on both OSes.
- `ci.yml` (`checks`, `build-launcher-windows`) still packages the server without Storybook. That is not a release path.
- Several axes are dropped as inert because the design system has no visual state for them: `TextField`, `SearchField`, `DateTimeField`, `Checkbox` and `CheckoutForm` disabled, `ProductCard inCart`. The dropping is correct. These are design-system gaps for a later task (RULES G, states).

## Server route security (K-PLT-150)

Probed on a real `node scripts/build-storybook.mjs <scratch>` build (249 files, 7.7 MB, extensions js, woff2, webp, svg, json, html and css, all in the type map), served by `apps/server/dist/main.js` with `KILO_STORYBOOK_DIR`:

- `/storybook` gives 301 to `/storybook/`. `/storybook/`, `?path=…`, `iframe.html`, `index.json`, `project.json`, `sb-manager/runtime.js`, the woff2 fonts and `favicon.svg` each give 200 with the right type, `nosniff`, `no-cache`, and immutable for `assets/*`.
- Traversal: `..%2f..%2fpackage.json` and `%2e%2e/%2e%2e/package.json` give 404 from the resolve-and-prefix check. Raw `assets/../../package.json` is normalized by the router and gives 404. Double-encoded `%252e…` gives 404.
- An unknown path without an extension falls back to the manager `index.html`, as the store does.
- `/boutique/` and `/health` are unaffected. Hosted mode serves it without CORS headers (test).
- Headless Chromium loaded `/storybook/?path=/story/actions-button--primary` through the server and rendered the story in the preview iframe, with no 4xx and no page errors.
- Same origin: Storybook shares the origin of `/boutique/` and of `/v1/public` (customer session cookie `HttpOnly; Path=/v1/public`, order links in `localStorage`). Any script injection in the Storybook bundle could therefore act as the signed-in customer. Storybook filters unsafe URL args, and this is documented in `docs/modules/platform.md`, so I record it as a question for the human, not a finding.

## Packaging and release (K-PLT-150)

- `package.mjs` copies `apps/desktop/dist/storybook` to `storybook/` and filters out the nested `apps/store/dist/storybook` of the full web build. `package.test.ts` and `scripts/package-server.test.mjs` assert that `storybook/index.html` is present exactly when it was built, and absent from `store/`.
- `release.yml` `build-server` builds Storybook before packaging, so the tar, zip and Hostinger zip all carry it. `smoke-server.mjs` requires 200 html on `/storybook/` and `/storybook/iframe.html` on Linux, Windows and the npm-installed Hostinger folder.
- The Dockerfile builds it and `test -f /out/server/storybook/index.html`. `compose.yaml` passes `KILO_STORYBOOK` (F8). Not built here: no Docker daemon used.
- About 250 extra files and 7.7 MB fit the Hostinger plan (600 000 inodes, 50 GB).

## Stories (K-DSY-038)

- Component APIs are unchanged: only `*.stories.tsx` changed under `src/`. Five new story files (BrandHero, PlateCluster, SectionIntro, StoryBlock, TickerBand) cover components that had none (R-M3).
- `excludeStories` stops the fixtures `slides` and `SLIDES` from showing up as broken stories. That was a real fix.
- The converted stories (AuthCard, CheckoutContact, CheckoutForm, OrderDetail, OrderQueue) keep the same story IDs and render the same trees through `meta.render` plus args. `OrderStatusBadge` gains a `Placed` story. `Desktop` and `Mobile` keep `render: all` and carry a dummy `args.status` for typing.
- No emoji, no hard-coded visual values: R-C5 and R-A rules respected. The store e2e suite, which relies on these components, is green.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-DSY-039 | design-system-agent | sonnet | F1 | `pnpm --filter @kilo/design-system figma && pnpm --filter @kilo/design-system test -- figma`. A new test asserts that the Button `md` variant is under 400 px wide and that no variant root has the `bg` fill. |
| K-DSY-040 | design-system-agent | sonnet | F2 | `pnpm --filter @kilo/design-system test -- figma/test/plugin`. The Starter test runs the plugin twice with `maxPages: 3` and both runs end with « Terminé ». |
| K-DSY-041 | design-system-agent | sonnet | F3, F4, F5, F6, F9, F10 (plugin and generator items) | same commands, plus two `figma` runs on different `--date` inputs that give no diff |
| K-DSY-042 | design-system-agent | sonnet | F7 | doc review by the reviewer |
| none | human | none | F8 | ratify c2ebd61, or hand it to build-agent |

K-DSY-041 and K-DSY-042 may be folded into K-DSY-039. F1 and F2 are the only blockers to approval.

## Probes run

- Ran the plugin twice on the fake API with `maxModes: 1, maxPages: 3`. The second run failed with a page-limit error (F2).
- Measured the first-variant width of all 98 components in `kilo-ds.json`: 97 are at least 990 px wide (F1).
- Classified the 2926 typography occurrences by cause (Écarts analysis).
- Measured Chromium's computed `border-width` for `1.5px` at DPR 1 and 2: `1px` at both (F5).
- Checked the 657 variant names for duplicates and forbidden characters, the 300 SVGs for `currentColor`, `url()` and `var()`, the emitted auto-layout enums, and zero-size nodes (24, clamped to 0.01 by the plugin).
- Ran a real Storybook build through the server: route, header and traversal matrix, and story rendering in Chromium (see the server route section).
- Started the server with `KILO_STORYBOOK=yes`: it exits with an English stack trace (F10).
- Regenerated the Figma data twice the same day: identical.

## Open questions for the human

- Should Storybook stay on the same origin as the store and its customer session, or move to a subdomain? The current « Décision provisoire » keeps it public on the same origin.
- Should the design system fix the inherited 24 px line height on buttons, chips and segmented controls so that they match `Text/label` (15/20)? That is a visual change. See F3.
- F8: do you ratify the orchestrator's edit of `deploy/compose.yaml` and `docs/pilot/hosting.md`?
