Kilo is the design system of a local-first till and back office for bulk grocers and greengrocers: receiving, stock, checkout, price labels. It borrows HelloFresh's warm cream ground, leaf green and small uppercase food tags, and Klarna's deep plum ink, pink accent, pill controls and condensed headlines.

## Principles

1. Built for a queue. One main action per view, targets of at least `size-touch`, no motion that moves a tile during a sale.
2. Readable at 60 cm on a 15 inch screen. Running text at the till is `caption` (14px) or larger. `overline` is for badges only.
3. Colour carries a role and always comes with a word or an icon.
4. Offline is normal. Show it with `SyncStatus` and keep every sale path open.
5. Prices and weights are facts. Display the scale's weight untouched and freeze printed prices.

## Content

- Interface copy is French, sentence case, addressed with « vous ».
- Buttons name the act: « Encaisser 24,60 € », « Confirmer la ligne », « Imprimer ».
- Errors state the fact and the way out: « Prix minimal : 5,70 €/kg ».
- Numbers use French format: `6,30 €/kg`, `0,742 kg`, dates `JJ/MM/AAAA`, `J-3` for expiry countdowns. Format money with `window.Kilo.eur`.
- No emoji.

## Colour

- Ground `bg`, content on `surface`, recessed areas `surface-sunken`. Text in `ink`, secondary in `ink-muted`.
- `ink` fill: the main action and the selected state.
- `leaf`: money and validation (Encaisser, Confirmer), in stock, success.
- `blush`: highlight (current section, Top ventes, selected container). Never a text colour on cream.
- `citrus`: lots to sell before expiry. `amber`: low stock and prices to review. `danger`: refusal and destruction.
- Category tints for tiles without photo: bulk `lilac-soft`, vegetables `leaf-soft`, fruit `blush-soft`, dry goods `amber-soft`.
- Light and dark themes share every token name. Light is the default for daylight shops.

## Type

- Display: Bricolage Grotesque, semi-condensed (`font-display`). Titles, totals, weights, prices.
- Text: Figtree (`font-sans`), with tabular figures everywhere amounts line up.
- Both are SIL Open Font License and shipped as files, so the app works offline.

## Shape, depth, space

- Pills (`radius-pill`) for anything you tap to act. `radius-md` for tiles and cards, `radius-lg` for panels and dialogs, `radius-xl` for the scale, `radius-xs` for badges.
- Separate with `line` borders and `shadow-card`. `shadow-overlay` is for dialogs only.
- 4px base. `space-3` between tiles, `space-4` inside cards, `space-6` screen gutters.
- Till layout: `SideNav` on the left, pinned and dynamic tile zones with catalogue in the centre, `TicketPanel` (`size-ticket-w`) on the right. Separate pinned from dynamic with a heading each.

## Motion, focus, states

- Press scales to 0.97 in 80ms. Reduced motion removes transitions.
- Focus ring: 3px solid `focus`.
- Disabled controls use `surface-sunken` with `ink-muted`.
- Control boundaries use `line-strong`; `line` is decorative.

## Iconography

Lucide line icons (ISC), 2px stroke, through `Icon`. Icons sit next to a label everywhere except `IconButton`. There is no logo yet: set the name in `display-xl`.
