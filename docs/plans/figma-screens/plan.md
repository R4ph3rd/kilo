# Figma: every Kilo screen, flow and state

Goal (human, 2027-01-01): one complete Figma file containing:
- the design system: variables, tokens, styles, components (done in v0.1.2);
- every screen of every Kilo app, all flows, and every screen and state variation;
- well-structured, correctly named pages, with screens in a clear hierarchy and the layer tree in reading order.

Earlier request (2026-12-29) covered the design system only. The same plugin (`packages/design-system/figma/`) is extended, so a single run builds one file.

## Scope

| App | Surface | Viewports |
| --- | --- | --- |
| Till, `apps/desktop` | installer, auth/bootstrap, sale (grid, weigh, free amount, payment, ticket), returns, prices, closing, till locked, receiving, stock, labels (queue, sheet, templates, repack, shelf weighing, history), pricing, orders (click & collect, pickup), management (presets, bag tares, order settings), compliance (closures, audit, archives, tech journal), restore, sync, settings, storefront admin, mobile scan | Till 1280×800; Tablet 1024×768 for screens the till uses on tablets; Mobile 390×844 for mobile scan and mobile pairing |
| Store, `apps/store` | home, category, product, offer, search, cart, checkout, order status, account, privacy | Mobile 390×844 and Desktop 1440×900 |
| Server launcher, `apps/server-launcher` | every state from `mock.ts` | Window 960×640 |

The list of states comes from the code, not from this table. Each builder inventories:
- every screen component and route;
- every branch that renders differently: empty, loading, error, offline, disabled, permission denied, provisional-decision hint, long content, dialog open;
- every step of the e2e flows (`apps/*/e2e/*.spec.ts`).

A coverage test fails when a screen component is not reached by any scenario.

Theme: every screen in light. Dark only where the app supports dark on that surface, and then for one representative state per screen, grouped as the « Sombre » variant.

## Figma structure (contract)

**Pages, in this order** (Professional plan or above):
- `00 Couverture` (version, date, Storybook link, how to read, écarts summary)
- `01 Sommaire` (table of every page, flow and screen count, with links)
- `02 Fondations` (variables and styles: colours, type, spacing, radius, elevation, grids)
- `03 Composants — <group>`, one page per INDEX.md group (existing)
- `10 Caisse — <flow>`, one page per till flow, numbered in journey order: `10 Caisse — Installation`, `11 Caisse — Connexion`, `12 Caisse — Vente`, …
- `30 Boutique — <flow>`, the same for the store
- `40 Lanceur serveur`
- `90 Écarts`

The numbering is final once the inventory lands: the pages follow the real journey of a store day, and the inventory doc records the order.

**On Starter** (3 pages): `Couverture & fondations`, `Composants`, `Écrans`, with one Figma Section per flow, in the same order and with the same names.

**Inside a flow page:**
- one Figma Section per sub-flow;
- frames laid left to right in step order;
- rows below for state variations of the same step.
- Frame name: `<flow nn>.<step nn> <Écran> — <état>`, for example `12.03 Vente — ticket ouvert, ligne pesée`.
- Viewport variants sit side by side with the suffix ` · Mobile` / ` · Desktop`.

**Layer tree:**
- the panel shows the frames in reading order (the plugin appends in the order Figma needs for this);
- inside a frame, the tree mirrors the DOM, with semantic names and no `div`;
- every DS component found in a screen is an **instance** of its component set, with its variant properties set, not a detached copy. Matching is done by `kl-*` class and the props the generator can read; anything unmatched is a plain frame, listed in écarts;
- text stays live text bound to text styles; colours are bound to variables.

**Prototype:** each step links to the next one through the element the e2e clicks (an « On click → Navigate to » reaction), so the flows play in Figma presentation mode.

## Scenario contract (shared by the generator and the apps)

Each app has `apps/<app>/figma/scenarios.mjs`. It exports:
- `app`: { id, title, order };
- `start(ctx) → { baseURL, stop() }`, which serves the built app with deterministic seeded data, a fixed clock of 2026-06-15T09:30:00 Europe/Paris, and no network beyond localhost;
- `flows`: an array of `{ id, title, order, steps: [{ id, title, state, viewports: [...], dark?: boolean, go: async (page, ctx) => {…}, next?: { stepId, click: <Playwright locator string> } }] }`.

`go` drives the app to that exact state, reusing e2e helpers where possible. Screens must be deterministic: no random ids or times on screen.

The generator:
- runs every scenario in Chromium;
- serializes the state the same way components are serialized;
- writes `screens` into kilo-ds.json, as a separate chunk file if size requires.

The plugin builds the pages above. The sources fingerprint includes the scenario files and the app `src/` trees.

## Tasks

| Wave | Task | Owner | Model | What |
| --- | --- | --- | --- | --- |
| 1 | K-DSY-051 | design-system-agent | sonnet | Generator and plugin: scenario runner, screen serialization, component instance matching, pages, sections, naming, layer ordering, prototype links, Starter fallback, a sommaire page with links, écarts for screens. Tests with a fake scenario and the fake Figma API. The size budget is checked (data split and chunked load if over about 20 MB). |
| 1 | K-POS-050 | frontend-builder | sonnet | Till inventory (`docs/design-system/SCREENS.md`, till section: every screen, flow, step and state, in journey order) and `apps/desktop/figma/scenarios.mjs` covering it. A coverage test: every screen component under `apps/desktop/src/features` is reached. |
| 1 | K-POS-051 | frontend-builder | sonnet | The same for `apps/store` and `apps/server-launcher`. |
| 2 | K-PLT-167 | build-agent | sonnet | CI and release: the staleness check covers screens, the Figma CI step time is acceptable (parallel or sharded), the release zip carries the chunked data, CI.md is updated. |
| 3 | review | reviewer | opus | Completeness against the inventory and the code, structure and naming, instances and not copies, determinism, CI green. |

Paths assigned for this plan:
- frontend-builder: `apps/desktop/figma/`, `apps/store/figma/`, `apps/server-launcher/figma/`, and its section of `docs/design-system/SCREENS.md`;
- design-system-agent: the rest of SCREENS.md (header, structure).

## Risks and decisions

- **Figma file size and plugin run time:** hundreds of frames. Mitigation: chunked data, a progress UI, resumable runs. Provisional decision.
- **Pages:** the Professional plan is needed for the page layout, and Starter gets sections. Provisional decision.
- **Dark theme:** one representative state per screen. Provisional decision.
- **Real Figma:** the plugin is still not run in real Figma (checklist FS-1). The human runs it once.
- **Other sessions:** a concurrent session adds import and scan screens (GeskoPro). They are added to scenarios when they land on main; the coverage test enforces it.
- **No new dependency.**
