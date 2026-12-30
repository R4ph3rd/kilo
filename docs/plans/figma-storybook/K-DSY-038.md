# K-DSY-038 Figma plugin that builds the Kilo design system file

- Owner: design-system-agent · sonnet · Paths: `packages/design-system/` (new folder `figma/`, scripts, tests), `docs/design-system/`.
- Read CLAUDE.md, docs/design-system/RULES.md, INDEX.md, `packages/design-system/src/tokens/tokens.json` and `tokens.ts`, and the stories.

## Goal

The human opens Figma Desktop, imports the plugin from its manifest (Plugins → Développement → Importer un plugin depuis un manifeste), runs it in an empty file, and gets a complete, editable design system file:

1. **Variables** (Figma local variables) generated from `tokens.json`:
   - collection « Couleurs » with modes Clair and Sombre;
   - collections for spacing, radius, sizes and touch targets;
   - typography numbers (sizes, line heights, weights), and anything else in tokens.json.

   Names use slash groups (for example `couleur/ink-muted`). Descriptions come from the token `usage`.
2. **Styles**:
   - text styles for each typography token or role, with font family and weights from the tokens;
   - colour styles (paint styles) bound to the variables;
   - effect styles for the shadows;
   - grid styles if tokens define breakpoints.
3. **Pages**: « Couverture » (name, version, date of generation, link `/storybook/`), « Tokens » (swatches, type scale, spacing, radius, shadows, each bound to its variable or style), then one page per group of components following INDEX.md sections (Primitives, Caisse, Boutique, Commandes, …).
4. **Components** for every component exported from `packages/design-system/src/index.ts` (99 folders today).
   - Each component is a **Figma component set** whose **variants** come from its stories and props: union props such as `variant`, `size`, `tone` and `status`, booleans such as `disabled`, `loading` and `selected`, and states.
   - Variant property names and values are the prop names and values.
   - Each instance is built as editable Figma layers: frames with auto layout where the DOM uses flex or grid, text layers, rectangles and vectors for icons (SVG imported with `createNodeFromSvg`).
   - Fills, strokes, radius, spacing and text are **bound to the variables and styles** whenever the rendered value equals a token; any value with no token is reported in a « Écarts » list, never silently hard-coded.
   - Component descriptions carry the INDEX.md summary and the Storybook path (`/storybook/?path=/story/<id>`).

## Approach

1. **Generator** (`packages/design-system/figma/generate.mjs`, Node). It builds Storybook (or uses the existing static build) and opens every story (or a curated variant list per component) in Chromium with the pre-installed Playwright. In the page it walks the rendered DOM and serializes a tree:
   - layout: boxes, flex direction, gap, padding, alignment, sizes;
   - computed colours, borders, radius, shadows, opacity;
   - text: content, font, size, weight, line height, letter spacing, alignment;
   - inline SVG markup for icons;
   - images as a bounded base64 size, or a placeholder for photos.

   Map computed values back to token names using `tokens.json`, for both light and dark themes. It writes `packages/design-system/figma/kilo-ds.json`, a generated, committed file; the size must stay reasonable, so dedupe icon SVGs.
2. **Plugin** (`packages/design-system/figma/plugin/manifest.json`, `code.js`, optional `ui.html` with a « Construire le fichier » button and a progress log). It reads `kilo-ds.json` (embedded at build time into `code.js` by the generator, since plugins cannot read local files) and creates variables, styles, pages and components in batches, with progress and safe re-runs. On a non-empty file it asks before replacing pages it created before, and never deletes pages it did not create.
3. A pnpm script: `pnpm --filter @kilo/design-system figma` regenerates the data and the plugin bundle.

## Verification

- Unit tests (vitest) for:
  - the token-to-variable mapping;
  - the value-to-token matcher, light and dark;
  - the variant extraction;
  - the serializer, run against a fixture DOM.
- A headless test of `code.js` against a **minimal fake `figma` API** (an in-repo stub recording the calls). It must create every variable and style and one component set per exported component, with the expected variant properties. It must report the number of values left unbound (« Écarts »), and the total must be listed in the report.
- Screenshots from the generator of 5 representative components in Chromium, committed outside git, which you look at. Compare them with the Storybook rendering in your report.
- Write a French doc `docs/design-system/FIGMA.md` covering:
  - how to run the plugin in Figma Desktop, step by step;
  - how to regenerate it after a change;
  - what is generated;
  - known limits, such as fonts that must be installed locally, and photos as placeholders.
- Run the DS tests, typecheck, `pnpm lint` and prettier.

You cannot run Figma itself here. Say so in the report, and list exactly which Figma plugin APIs you rely on: `figma.variables.createVariableCollection`, `createVariable`, `setBoundVariable` / `setBoundVariableForPaint`, `createTextStyle`, `createPaintStyle`, `createEffectStyle`, `createComponent`, `combineAsVariants`, `createNodeFromSvg`, `loadFontAsync`, `createPage`. Check them against the stub.

Commit `K-DSY-038: Figma plugin generating the Kilo design system file`, with the trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`. Add files by name, never push.

Report:
- the counts of variables, styles, components and variants;
- the « Écarts » count;
- what is unverified.
