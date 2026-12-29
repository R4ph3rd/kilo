# Design system rules

Numbered so reviews can cite them (for example "violates R-A3"). Source: `docs/design-system/source/README.md` (archived hand-off), made checkable. Context of use: counter tablets and 15 inch touch screens, read at about 60 cm, wet or busy hands, queue pressure, light and dark themes. A rule you believe is wrong is an escalation, not a local workaround.

## A. App code (apps/desktop/src and any other consumer)

- **R-A1** Import UI only from `@kilo/design-system` (and `@kilo/design-system/styles.css` once, in the app entry). No deep imports into `packages/design-system/src`.
- **R-A2** No hex, `rgb()`, `hsl()` or named colours in app code. Colours come from tokens (`var(--ink)`) or from component props.
- **R-A3** No `px`, `rem` or `em` literals in app code, in TS, JSX, inline styles or CSS. Sizes, gaps and radii come from tokens.
- **R-A4** No raw `<button>`, `<input>`, `<select>`, `<textarea>`, `<table>` or `<dialog>` in app code. Use `Button`, `IconButton`, `TextField`, `TextArea` (multi-line, counter), `FileField` (file picker, never `type="file"` on a `TextField`), `DateTimeField`, `SearchField`, `Select`, `Checkbox`, `Toggle`, `Numpad`, `DataTable`, `Dialog`. (The ESLint rule currently flags only raw `<button>`, `<input>` and `<select>` elements. It does not yet catch `<textarea>`, `<table>` or `<dialog>`, nor rem/em values, named colours or px built by string concatenation: those are caught in review and in the compliance audit.)
- **R-A5** No local copy or reimplementation of an indexed component. A missing piece is a component request to design-system-agent (format in `docs/modules/design-system.md`).
- **R-A6** The only layout helpers allowed in app code are the primitives `Stack`, `Inline`, `Grid`, `Panel`, `PageLayout`, `Container`, `Show`, and CSS custom properties of tokens (`var(--space-*)`, `var(--size-*)`, `var(--radius-*)`). No other CSS value.
- **R-A7** Format every amount with `eur()`. Never `toFixed`, `toLocaleString` or string concatenation with `€` in app code.
- **R-A8** Interface copy goes through i18n keys (fr-FR default). Components receive already translated strings; they do not translate.
- **R-A9** Theme is switched only by `data-theme="light|dark"` on an ancestor. App code never branches on theme to choose colours.

## B. Principles

- **R-P1** Built for a queue: one main action per view (`Button variant="primary"` or `pay`, never two), targets at least `size-touch` (48px), no motion that moves a tile during a sale.
- **R-P2** Readable at 60 cm: running text is `caption` (14px) or larger. `overline` (12px) is for badges only.
- **R-P3** Colour carries a role and always comes with a word or an icon. Never colour alone.
- **R-P4** Offline is normal: show it with `SyncStatus` and keep every sale path open. Never block a sale on sync.
- **R-P5** Prices and weights are facts: display the scale weight untouched (strings as read, no rounding or recomputation) and print prices from frozen snapshots.

## C. Content

- **R-C1** French, sentence case, addressed with « vous ».
- **R-C2** Buttons name the act and carry the amount when money moves: « Encaisser 24,60 € », « Confirmer la ligne », « Imprimer ».
- **R-C3** Errors state the fact and the way out: « Prix minimal : 5,70 €/kg ».
- **R-C4** French number formats: `6,30 €/kg`, `0,742 kg`, dates `JJ/MM/AAAA`, expiry countdown `J-3`. Decimal comma everywhere, including keypad entry.
- **R-C5** No emoji, anywhere in the UI or its stories.

## D. Colour

- **R-D1** Ground `bg`, content on `surface`, recessed areas on `surface-sunken`. Text in `ink`, secondary text in `ink-muted`.
- **R-D2** `ink` fill is the main action and the selected state.
- **R-D3** `leaf` means money and validation (Encaisser, Confirmer), in stock, success. Nothing else is leaf.
- **R-D4** `blush` is highlight (current section, Top ventes, selected container). Never a text colour on cream.
- **R-D5** `citrus` is lots to sell before expiry. `amber` is low stock and prices to review. `danger` is refusal and destruction. Do not reuse them for decoration.
- **R-D6** Category tints for tiles without photo: bulk `lilac-soft`, vegetables `leaf-soft`, fruit `blush-soft`, dry goods `amber-soft` (the `category` prop of `ProductTile`).
- **R-D7** Light and dark themes share every token name. Light is the default for daylight shops. Both must keep text contrast at least 4.5:1 and control boundaries at least 3:1.
- **R-D8** Control boundaries use `line-strong`; `line` is decorative only.
- **R-D9** Printed labels are black on white (`label-ink` on `label-paper`), in both themes.

## E. Type

- **R-E1** Display face Bricolage Grotesque (`font-display`) for titles, totals, weights and prices. Text face Figtree (`font-sans`) with tabular figures wherever amounts line up.
- **R-E2** Use only the type scale (`display-xl`, `display-lg`, `title`, `heading`, `body-lg`, `body`, `label`, `caption`, `overline`) through the utility classes or `--text-*` tokens. No other font size.
- **R-E3** Fonts ship as files with the package (SIL OFL), so the app works offline. No web font CDN.

## F. Shape, depth, space

- **R-F1** Pills (`radius-pill`) for anything you tap to act. `radius-md` for tiles and cards, `radius-lg` for panels and dialogs, `radius-xl` for the scale, `radius-xs` for badges.
- **R-F2** Separate with `line` borders and `shadow-card`. `shadow-overlay` is for dialogs only.
- **R-F3** 4px base grid. `space-3` between tiles, `space-4` inside cards, `space-6` for screen gutters. Only `--space-*` values.
- **R-F4** Till layout: `SideNav` on the left, pinned and dynamic tile zones with catalogue in the centre, `TicketPanel` (`size-ticket-w`) on the right. Separate pinned from dynamic with a heading each (`PageLayout` and `Panel`).

## G. Motion, focus, states

- **R-G1** Press scales to 0.97 in 80ms. Reduced motion removes every transition (`prefers-reduced-motion`).
- **R-G1b** A tab-like control (`SegmentedControl`, `CategoryTabs`) moves its active pill to the new tab with a short spring bounce (`--kl-spring`, `--kl-slide-ms`). It does not animate on first paint, follows resizes, and is static under reduced motion.
- **R-G2** Focus ring is 3px solid `focus`, never removed.
- **R-G3** Disabled controls use `surface-sunken` with `ink-muted`.
- **R-G4** State vocabulary is fixed: default, hover, pressed, focus, disabled, selected, error. Domain states: stock `ok|low|out`, sync `synced|syncing|offline|outdated`, scale `stable|settling`, expiry neutral, `J-n`, `Dépassée`, print `pending|printed|error`.
- **R-G5** The dynamic product grid never reorders while a ticket is open. Out-of-stock tiles never take a top dynamic slot and stay tappable behind a `Dialog` confirmation.
- **R-G6** A row action that is secondary (line discount, line removal) hides behind a sideways swipe with a keyboard path (ArrowLeft, Escape) and never as a selected state or a trash icon on every row. Tap feedback on a tile is a transient flash (about 250 ms), never a stroke that stays. Reduced motion keeps the function and drops the stretch and bounce.

## H. Iconography

- **R-H1** Lucide line icons (ISC), 2px stroke, always through `Icon`. No other icon source, no emoji.
- **R-H2** Icons sit next to a label everywhere except `IconButton`, which must have `label`.
- **R-H3** There is no logo yet: set the name in `display-xl`.

## I. Accessibility and numbers

- **R-I1** Every interactive component keeps its accessible name: `IconButton` requires `label`, `Toggle` is `role="switch"`, groups carry `aria-label`.
- **R-I2** Numbers are tabular and right-aligned in tables (`num` columns). Money in integer micro-euros in storage, converted at the display edge with `eur()`.
- **R-I3** Weights displayed exactly as read from the scale (R-P5); the `Numpad` never edits one.
- **R-I4** Every money prop of every component is an integer number of micro-euros (1 € = 1 000 000), never a float. Components format with `eur()` and do sums in integer micros or cents only: no `Math.round`, `parseFloat`, `toFixed` or float multiplication on money (enforced by `src/money-sources.test.ts`). Components that add amounts (`TicketPanel`, `PaymentPanel`) expect cent-aligned inputs and assert it in dev, so the displayed total equals the sum of the displayed lines. A barcode price and the printed price come from the same rounded integer. Weights stay strings.

## R. Phone layout (till app on a phone, K-DSY-038)

- **R-R1** The phone layout starts below `bp-md` (narrower than 768px) and is built into the components: `PageLayout`, `SideNav` (bottom bar, none for a single section), `TopBar`, fields, `SegmentedControl`, `StepIndicator`, `Grid`. App code writes no media query (R-A3). At 768px and wider nothing changes.
- **R-R2** At 360px nothing scrolls sideways except the bottom bar, `CategoryTabs` and a `DataTable` inside its own frame. A table that would need sideways scrolling is replaced by cards with `Show` (`ReceptionLineCard` for received lines). Touch targets stay at least `size-touch`.
- **R-R3** Camera scanning uses `ScanOverlay`, always with a manual entry way out.

## N. Feedback

- **R-N1** A success (or error) confirmation of a user action uses `ActionFeedback` placed next to or under the control that triggered it, and disappears by itself (about 2,5 s). The global `Toast` is for system events only (sync, print queue, background results), never for « enregistré » after a click.
- **R-N2** A line count is written with its French singular: « 0 ligne », « 1 ligne », « N lignes ». Apps that format counts themselves follow the same rule.

## S. Storefront (customer shop, `apps/store`, K-DSY-024)

The shop is read on phones (from 360 px) and desktops, by customers, not by staff under queue pressure. Rules A (app code), D (colour), E (type), F (shape), G (states), H (icons), I (numbers) and N (feedback) still apply. Details and examples: `STOREFRONT.md`.

- **R-S1** Responsive layout is done with the design system only: `Container` for the page column, `Grid min="size-card-w"` or `min="size-offer-w"` for fluid grids, `Show above|below="md"` to swap blocks, and components that adapt by themselves. App code writes no media query, no container query and no px (R-A3). Breakpoints are tokens `bp-sm` 480, `bp-md` 768, `bp-lg` 1024, `bp-xl` 1280.
- **R-S2** Nothing scrolls horizontally at 360 px except `CategoryNav` chips and the `SlotPicker` day chips. Touch targets stay at least `size-touch` (48px) on every viewport.
- **R-S3** Prices are TTC, shown with `PriceTag` or `eur()` (R-A7): « 6,30 €/kg », « 1,25 €/pièce ». A weighed (vrac) product shows the chosen weight, an estimated total with « ≈ » and the note « Prix au poids réel ». A promo shows the new price, the struck original and « −X % » (rounded down). Never a float (R-I4).
- **R-S4** Availability uses the three words « En stock », « Bientôt épuisé », « Épuisé » with an icon, never a quantity and never colour alone (R-P3). An « Épuisé » product stays visible, dimmed, with a disabled button.
- **R-S5** Pictures go through `ProductImage`: `alt` is the product name, lazy loading except on the first screen, no layout shift, no picture and no illustration when there is no image or it fails: a calm tinted placeholder (optional category label in small caps) that keeps the grid aligned. No text is baked into a photo, and the text of a banner never sits on a photo (it sits on a tone ground beside or below it).
- **R-S6** Promo and offer highlight use `blush` (R-D4). `leaf` stays for « En stock » and validation (R-D3). `citrus` and `amber` keep their stock and expiry meaning (R-D5). Category tints (`ProductImage`) use the `*-soft` tokens only.
- **R-S7** One primary action per view (R-P1) with one exception: the add button of each product card is `primary`, because a catalogue page is a list of equal choices. The cart drawer then has one primary action, the `CartSummary` button, and the header cart button is `primary` only while the cart is closed.
- **R-S8** A carousel never starts on its own unless the app sets `autoplayMs` of at least 5000, never moves under `prefers-reduced-motion`, pauses on hover and focus, and always offers arrows and dots with accessible names. A single banner has no controls.
- **R-S9** Cut-outs first (K-DSY-031): produce (fruit, vegetables, herbs) is shown as a simple transparent cut-out through `ProductImage fit="contain"` (inner padding, soft category tint, CSS ground shadow, never cropped). Specific products (épicerie, vrac, boissons, crèmerie) have no image: no picture, no illustration, the tinted text placeholder. The same applies to aisle tiles (`CategoryTile`, human rule 2026-12-23): without a produce cut-out they show the tint and label only. `CategoryIllustration` is not a product or aisle fallback; it stays only for `cover` hero slides.
- **R-S10** The landing page opens with ONE `BrandHero` (full-bleed, outside `Container`) followed by a `TickerBand`. Its call to action is the single primary action of the first screen (R-S7 exception stays for product cards). Marquee and floating plates never move under `prefers-reduced-motion`, and the marquee pauses on hover. Hero text sits on the flat `hero` ground, never on a photo (R-S5).

## O. Orders (click and collect, K-DSY-035)

- **R-O1** In the order queue each `OrderCard` carries its own single primary action (Accepter, Marquer prête, Encaisser): the queue is a list of equal choices, an exception to R-P1 like R-S7.
- **R-O2** The queue never reorders while the cashier is working on it; a new order is signalled by the « Nouveau » mark and the nav count, not by motion.
- **R-O3** An order amount that depends on a weight still to be read shows « ≈ » and « estimé » (R-S3, invariant 4). Customer contact details are shown from the server only and never stored by the till.

## J. Maintaining the system (design-system-agent)

- **R-M1** Every value in a component comes from a token. No magic numbers; legacy literals from the hand-off stay only where they reproduce its visual output.
- **R-M2** Components are controlled-or-uncontrolled and presentational, with no data access.
- **R-M3** A new or changed component gets its `INDEX.md` row in the same change (`src/index.test.ts` fails on drift), a story and tests for every state.
- **R-M4** Existing token values never change without an escalation. Additions follow the naming of existing tokens.
- **R-M5** A change to an existing component API is breaking: list the affected usages in the report.
