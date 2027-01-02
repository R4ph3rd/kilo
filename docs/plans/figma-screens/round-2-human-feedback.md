# Figma screens: human feedback after the first real Figma run (2027-01-01)

The human ran the plugin in real Figma. It imports a lot, but:

1. **Structure.** The canvas and the page tree are not professionally structured:
   - items must sit in white-background frames, properly laid out;
   - the page tree needs section separators made of empty pages;
   - the canvas needs large titles so it can be read zoomed out.
2. **Flows.** Not every screen needed to build the complete user flows is generated, and the prototype links between screens are missing.
3. **Fidelity.** There are many generation errors:
   - grids that should be 3×3 come out 2×5;
   - items overlap;
   - alignment is wrong;
   - variant values and properties conflict;
   - changing a prop value changes nothing on the component;
   - components are badly generated, with children spilling out;
   - spacing is wrong.

The root cause of item 3 is that every check so far ran against a fake Figma API that records calls and computes no layout. Nothing compared what Figma actually lays out with what the browser drew. The fix starts with a measurement, not with guesses.

## Tasks

| Wave | Task | Owner | Model | What |
| --- | --- | --- | --- | --- |
| 1 | K-DSY-057 | design-system-agent (new instance) | sonnet | **Fidelity measurement.** (a) An offline auto-layout emulator of Figma's rules (direction, wrap, gap, counter-axis gap, padding, sizing fixed/hug/fill, min/max, alignment, absolute children, clipping, text auto-resize), applied to the serialized tree and compared box by box with the Chromium capture: a `fidelity` report per component variant and per screen, with a threshold and a test in CI. (b) A « Vérifier » mode in the plugin: after building, it reads back `absoluteBoundingBox` from real Figma, compares it with the captured boxes, and shows or exports a JSON report, so the human can send the real result. (c) A variant audit: each combination is unique, names follow `Prop=Value`, there are no conflicting or duplicate properties, and every property value changes the rendering, otherwise it is removed or turned into the correct boolean, text or instance-swap component property, bound to its layer. |
| 2 | K-DSY-058 | same instance | sonnet | **Fidelity fixes** driven by the 057 reports: CSS grid to wrap or nested auto layout with exact column counts, overlap, alignment, spacing, overflow and clipping, variant properties. Target: 0 boxes off by more than 1 px in the emulator on components, under 1 % on screens, each remaining difference listed as an écart. |
| 1 | K-DSY-059 | design-system-agent (current instance, after K-DSY-056) | sonnet | **Canvas and page tree structure** (contract below). |
| 2 | K-DSY-060 | design-system-agent (current instance) | sonnet | **Complete flows with prototype links** (contract below). |
| 3 | K-DSY-061 | design-system-agent | sonnet | Final regeneration, `--check`, FIGMA.md. |
| 3 | review | reviewer | opus | Against this file and plan.md, including the fidelity reports. |

## Structure contract (provisional decisions)

**Page tree**, in this order. Separator pages are empty and named with a long dash line and a capitalized title.

- `Couverture`
- `Sommaire`
- `Journal des versions`
- `———  FONDATIONS  ———`
- `Couleurs`
- `Typographie`
- `Espacements, rayons, tailles`
- `Icônes et illustrations`
- `———  COMPOSANTS  ———`
- one page per INDEX.md group
- `———  CAISSE  ———`
- till flow pages
- `———  BOUTIQUE  ———`
- store pages
- `———  LANCEUR SERVEUR  ———`
- launcher pages
- `———  ANNEXES  ———`
- `Écarts`
- `Rapport de fidélité`

Starter (3 pages) cannot have separators: keep the 3-page fallback, and on each page mark the same sections with large title bands.

**Canvas.** Every page starts with a header frame at the top left: a title (96 px, display style), a one-line description, the version, and a link to Storybook. Below it, content sits on a grid of white frames (cards):
- each card has 64 px padding, the `surface` token fill (white in Clair), an 8 px radius and a light border;
- each card carries its title (48 px), a short description, and then the content;
- component pages get one card per component: the name, the Storybook link, the component set laid out on a readable variant grid with property labels on its axes, then usage notes;
- foundations get one card per token group, with swatches and specimens;
- cards are placed with auto layout in columns with a fixed gap (160 px), never overlapping, and ordered as in INDEX.md;
- layer names are clean, with no auto-generated "Frame 123".

**Flow pages** show one section per flow:
- a title band, 96 px, with the flow name and its steps;
- then the steps, left to right, with a 200 px gap;
- each step has a title label (32 px) above its frame;
- the states of a step are stacked under it, with a label each;
- all of it inside a white card per flow.

## Flow contract (provisional decisions)

- **Complete flows.** Every step and transition in the inventories (`docs/design-system/screens/*.md`) is a frame, including the intermediate screens between two steps. A flow has no gap in its steps: if an inventory transition has no screen, the generator fails. Coverage is reported per flow: steps, states, links.
- **Prototype links work everywhere.** Figma cannot link two pages, so the pages are grouped by journey, and every flow of a journey is on the same page:
  - Caisse — Vente et retours;
  - Caisse — Réception et stocks;
  - Caisse — Étiquettes et prix;
  - Caisse — Administration et conformité;
  - Boutique — Parcours client;
  - Boutique — Compte;
  - Lanceur.

  The exact grouping is chosen to minimise the links that cross pages. Each flow gets a Figma **flow starting point**, named after it, so presentation mode lists every flow. A link that still crosses pages keeps the « → Suite » label, and the report counts them, with a target of 0.
- Each interactive element that triggers a transition in the scenario is the hotspot: ON_CLICK → NAVIGATE, with Smart animate off. Overlays (dialogs, drawers) use OPEN_OVERLAY when the scenario opens one over the same screen. Back actions use BACK.

## K-POS-055 result and follow-ups (2027-01-01)

Merged as 6215258: 464 frame-to-frame links, 0 crossing pages, 0 steps without a transition (flows.mjs). Till double run 454/455 identical (`conformite.z-detail` signature text differed once under load, not reproduced in two further runs). Store 188/188, launcher 22/22.

Added to K-DSY-061 (design-system-agent), before the final regeneration:
- `parseInventory` (lib/screens/inventory.mjs) must read the desktop "Retour" lines and transitions listed under a state, so the inventory check covers them.
- The build keeps only one click per layer: report or handle layers carrying several transitions.
- A BACK action returns to the previously visited frame, not the listed target: document it in FIGMA.md, or use NAVIGATE to the target where the target is fixed.
- Re-check `conformite.z-detail` determinism in the final `--twice` run.

## K-DSY-058b result and orchestrator decisions (2027-01-02)

Screens on the emulator: 526/76225 boxes off by more than 1 px (0.69 %), 0 overlaps, 33 overflows. Components: 5/23638 (documented écarts).

Decisions (orchestrator, provisional; the reviewer checks them):
- Accepted: a left-aligned text narrower than its captured block line, with its letters in the same place, is not counted as a difference (161 boxes). Without it the figure is 0.90 %, still under target.
- Accepted: 422 unmatched elements (K-DSY-056 tip, same captures: 291). The excess is wrapped paragraphs now drawn as plain layers that match the capture, instead of instances drawn at the wrong width. Fidelity comes before instance count.
- Left for later, not blocking: ProductTile price foot, StoreFooter paragraph, multiline input on 29.13, BrandHero and OrderStatusTimeline text column, Toggle visible disabled state.
