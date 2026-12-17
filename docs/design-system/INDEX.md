# Component index

One row per exported component of `@kilo/design-system`. Read `RULES.md` first. Source of truth for props is `packages/design-system/src/components/<Name>/<Name>.tsx`; browse everything in Storybook (`pnpm --filter @kilo/design-system storybook`, port 6006).

```ts
import '@kilo/design-system/styles.css'; // once, in the app entry
import { Button, ProductTile, eur } from '@kilo/design-system';
```

The first column is parsed by `src/index.test.ts`: every exported component must have exactly one row, and every row must be exported. The internal helpers `Barcode` and `ean13` are not part of the API. All components also take `className`, `id` and `data-testid` unless they spread DOM attributes already.

## Foundations

Icons, formatting and tokens.

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `Icon` | `name: IconName`, `size?: number` (20), `label?: string` | decorative (aria-hidden) or labelled (role img) | 48 Lucide line icons (ISC), stroke `currentColor`. 20px in buttons, 24px in navigation. Pass `label` only when the icon stands alone. Includes `chevron-up` (mirror of `chevron-down`, for sort and collapse), `external`, `log-in`, `log-out`, `edit` (pencil), `eye`, `file-text` (cheque), `copy` (two sheets, for copy buttons), `trend-down` (downward trend: stock loss, never a bin), `settings` (gear: parameters). `IconName` and `iconNames` are exported. |
| `eur` | `eur(micros: number): string`, `eurPrecise(micros, maxDecimals = 4): string`. Helpers: `MICROS_PER_EUR`, `MICROS_PER_CENT`, `microsToCents`, `centsToMicros`, `parseCents(numpadString)`, `clampInput(numpadString)` (bounds a programmatic keypad string like the keypad does), `centsToInput(cents)` | n/a | Display formatter: integer micro-euros in, `6,30 €` out (half rounded away from zero to the cent, integer arithmetic, non-breaking spaces, French grouping). `eurPrecise` is for unit costs and prices below the cent: up to `maxDecimals` (2 to 6) decimals, trailing zeros trimmed, never fewer than 2 (`3 456 700` gives `3,4567 €`, `2 500 000` gives `2,50 €`), half away from zero. Use `eur()` for totals and ticket lines. Throws on a non-integer. Use it for every amount shown. Money props are integer micro-euros. |

## Actions

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `Button` | `variant?: primary|pay|secondary|ghost|danger`, `size?: md|lg|xl`, `icon?: IconName`, `iconEnd?: IconName` (after the label, e.g. `external` for links leaving the app), `block?`, `children`, any button attribute | default, hover, pressed (scale .97), focus ring, disabled | `primary` (ink) is the one main action of a view; `pay` (leaf) only for actions that record money or stock (Encaisser, Valider, Confirmer la ligne). md 48px, lg 56px, xl 72px. Label with a verb, include the amount when money moves. |
| `IconButton` | `icon: IconName`, `label: string` (required accessible name), `variant?: ghost|secondary|primary`, any button attribute | default, hover, pressed, disabled | Round 48px button for a single icon. `label` doubles as tooltip. |
| `SegmentedControl` | `options: {value,label,icon?}[]`, `value?`, `defaultValue?`, `onChange?(v)`, `label: string`, `block?` | selected (aria-pressed), controlled or uncontrolled | Two to four exclusive choices (sale mode, payment method). More than four: CategoryTabs. |
| `Chip` | `selected?`, `defaultSelected?`, `count?`, `onChange?(selected)`, `children` | off, on (check icon), controlled or uncontrolled | Toggleable filter for catalogue, register and print queue. The check mark means colour is never the only cue. |

## Forms

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `TextField` | `label: string`, `suffix?`, `hint?`, `error?`, `required?`, any input attribute | default, hint, error (aria-invalid, alert icon), required, disabled | Labelled 48px input. Keep the label visible, units in `suffix`. `error` states what to do and replaces the hint. Prefill from a scan and say so with `hint`. |
| `SearchField` | `placeholder?`, `fullWidth?`, any input attribute (`value`, `onChange`) | default, focus | Pill search input for names. Minimum width keeps « Rechercher un produit » fully readable; `fullWidth` stretches it to its container. HID scanners type like a keyboard: route scans to ScanField. |
| `Select` | `label: string`, `options: string[] \| {value,label}[]`, `value?` (matches the option value), `hint?`, any select attribute | default, focus, disabled | Native select for short known lists (supplier, VAT rate). The value has its own inline padding (`space-1` start, `space-2` end) inside the field padding, so text never touches the border or the chevron. Use `{value,label}` when the stored id differs from the shown text. |
| `QuantityStepper` | `value?`, `defaultValue?` (1), `min?` (0), `max?` (999), `onChange?(n)`, `label?` | minus disabled at min, plus disabled at max | Units, parcel count, label copies. Weights come from the scale, never from a stepper. |
| `Toggle` | `label: string`, `checked?`, `defaultChecked?`, `onChange?(v)`, `disabled?` | off, on, disabled; role switch | Immediate on/off setting, no save button. |
| `Checkbox` | `label: string`, any input attribute (`checked`, `defaultChecked`, `onChange`) | unchecked, checked, focus, disabled | Multiple selection in a form validated afterwards. |
| `Numpad` | `value?`, `defaultValue?`, `onChange?(v: string)`, `unit?` (€), `label?`, `decimals?` (2), `maxIntegerDigits?` (9), `mask?` (false), `allowDecimal?` (true), `maxLength?`, `onSubmit?(v)`, `maskedCountLabel?(n: number): string` (French default `N caractère(s) saisi(s)`), `deleteLabel?` (`Effacer`) | empty (shows 0), decimal comma, decimals limit, integer digits limit, delete, masked, integer only, maxLength reached | Touch keypad with 56px keys and the French decimal comma. Free amount, cash received, manual tare. Never edits a weight read from the scale. Value is a string such as `4,50`. PIN entry: `mask allowDecimal={false} maxLength={n}`, the display shows bullets only with an accessible label giving the count, never the digits (`onChange` still gets the real value). `allowDecimal={false}` swaps the comma key for an empty cell. Physical keyboard while the display or pad has focus: digits, Backspace, Enter (calls `onSubmit`), comma or period when decimals are allowed. |

## Feedback

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `Badge` | `tone?: neutral|leaf|blush|lilac|citrus|amber|info|danger`, `icon?`, `children` | one per tone | Short uppercase status with squared corners. Always carries a word. |
| `ReasonTag` | `reason: top|new|expiring`, `label?: string` (already translated words replacing the default ones) | top (blush), new (leaf), expiring (citrus) | Why a tile sits in the dynamic zone. Icon plus words. Use `label` for a more specific reason in the dynamic zone (`ProductTile reasonLabel` passes it through). |
| `ProgressBar` | `label` (already translated, also the accessible name), `value?`, `max?` (100), `showValue?` | determinate (value/max, clamped), indeterminate (no `value`, sliding bar, static under reduced motion) | `role=progressbar` with `aria-valuenow`/`max`. Use inside a blocking `Dialog` or a panel for operations longer than a second. Give `value` whenever progress is known. |
| `Banner` | `tone?: info|success|warning|danger`, `title`, `children?`, `action?` | info, success, warning, danger (role alert) | Persistent in-page message. State the fact first, then the figure or the way out. |
| `ProvisionalNotice` | `title` (already translated, for example « Décision provisoire »), `children` (one sentence: the placeholder behaviour in force), `compact?` (one inline line), `tag?` (already translated, for example « en cours de validation ») | full (amber ground, alert icon, title, sentence, optional tag), compact (inline, one line, wraps on narrow widths); role note labelled by its title | Flags behaviour resting on a placeholder fiscal or security decision (see `docs/plans/post-mvp-checklist.md`). Use full form at the top of a screen or panel, compact for a till warning or wizard step. Never the only signal of an error: use `Banner` for faults. Strings come from the app (i18n). |
| `AuditCheckRow` | `name`, `status: ok|warning|fail`, `detail?`, `action?` (ReactNode), `labels?: Partial<Record<status, string>>` | ok (leaf, check, « Conforme »), warning (amber, « À vérifier »), fail (danger, role alert, « Non conforme »), with or without action | One `li` of the Conformité audit list (put inside `AuditList`). Status is a badge with icon and word, never colour alone. Detail is the figure or the way out. Use `Banner` for the page-level summary. |
| `AuditList` | `aria-label?` (already translated), `children` (`AuditCheckRow`s) | with or without label | The `ul` for `AuditCheckRow` children (same pattern as `HeldTicketList`: the list component owns the `ul`, R-A6 forbids it in app code). No bullets, token layout. Always pass `aria-label`. A failing row has `role=alert`, which screen readers announce in place of the list item. |
| `ActionFeedback` | `message?` (ReactNode, empty = nothing shown), `tone?: success|error` (success), `duration?` ms (2500), `triggerKey?` (replays the same message), `onDismiss?`, `overlay?` | empty (live region mounted), success (leaf, check), error (danger, alert), overlay (anchored under a positioned parent, no layout shift) | Confirmation of a user action, placed next to or under the control that was clicked (« Prix de « Abricots » enregistré »); disappears by itself, `role="status"` (alert for error). One line of space is reserved so nothing jumps. The app keeps `message` in state and clears it in `onDismiss`. Rule R-N1. |
| `QrCode` | `value`, `size?` (72), `label?` (accessible name, default `QR <value>`) | default | Black-on-white QR (`label-ink` on `label-paper`, both themes, scannable). Use `label` when the value is a secret (mobile pairing code in Réglages) so the payload is not read out. Same code also used inside bin and shelf labels. |
| `CameraPreview` | `stream?: MediaStream \| null`, `label` (already translated, accessible name), `state?: idle\|active\|error` (active with a stream, else idle), `errorText?` | idle (scan icon and label placeholder), active (`<video autoplay playsinline muted>` attached by ref to `stream`), error (danger icon, `errorText`, role alert) | Camera view for scanning (mobile scan of a barcode or pairing QR). 100 % of its container width, ratio token `size-camera-ratio` (4 / 3), `radius-md`, never overflows a 320 px viewport. The app owns `getUserMedia` and stops the tracks; the component only attaches the stream. Strings from the app (i18n). |
| `Toast` | `children`, `actionLabel?`, `onAction?`, `icon?` | with or without action | System event on an inverse pill (not a confirmation of a user action: use `ActionFeedback`); dismiss after 4 seconds (the app owns the timer). Never over Encaisser, never for errors that need a decision. |
| `Dialog` | `title`, `children`, `confirmLabel`, `cancelLabel?` (Annuler), `danger?`, `info?`, `closeLabel?` (Fermer), `confirmDisabled?`, `inline?`, `blocking?`, `onConfirm?`, `onCancel?` | modal with scrim, inline, danger, info, confirm disabled, blocking | Blocking confirmation (rupture sale, void, day close). Escape calls `onCancel`. In the modal form focus moves to the first enabled button (Annuler) on open, Tab is trapped inside, and focus returns to the opener on close. `confirmDisabled` keeps Annuler and Escape working while a form inside is incomplete. `blocking` is for long operations (trial dataset load, server install): no buttons (`confirmLabel` then optional), Escape, Tab and scrim do nothing, focus stays on the dialog, `aria-busy`. Put a `ProgressBar` in the body and close it from the app when the work ends. `info` is the information-only form (explanations, details): a single primary close button (`closeLabel`), focused on open; the button and Escape call `onCancel`; `confirmLabel`, `onConfirm`, `danger` are ignored. This is the ConfirmDialog of the MVP list. Out-of-stock sale confirmation: `<Dialog title="Vendre un produit en rupture ?" confirmLabel="Vendre">` opened by the tap on a `stock="out"` tile. |
| `EmptyState` | `icon?`, `title`, `children`, `action?` | n/a | Blush disc, one line on what is empty, one on how it fills, at most one action. |
| `SyncStatus` | `state?: synced|syncing|offline`, `pending?` | synced (leaf), syncing (info), offline (amber, count) | Offline is normal operation: amber, informative, never blocks a sale. |

## Navigation

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `TopBar` | `title`, `store?`, `user?`, `sync?`, `pending?`, `children?` (centre slot) | sync states | 72px application header with screen title, optional centre content, sync state and user. |
| `SideNav` | `items?: {id,label,icon}[]`, `active?` (controlled: follows the prop; undefined = uncontrolled), `badges?: Record<id,number>`, `onSelect?(id)` | current (blush pill), badges | Left rail. Default items are the seven till sections; pass `items` with already translated (i18n) labels for the real app. `DEFAULT_NAV` is exported. |
| `CategoryTabs` | `categories: string[]`, `active?` (controlled when set), `onSelect?(c)` | selected tab | Scrollable pill tabs for catalogue categories. |
| `StepIndicator` | `steps: string[]`, `current?` (0) | done (check), current, upcoming | Progress through a reception. |

## Checkout

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `ProductTile` | `name`, `price: number` (micro-euros), `unit?` (kg), `category?: bulk|produce|fruit|dry`, `image?`, `reason?: top|new|expiring`, `reasonLabel?`, `stock?: ok|low|out`, `pinned?`, `selected?`, `fluid?: boolean`, `onAdd?`, plus `className`, `id`, `data-testid` | normal, low stock (amber Stock bas badge with icon), out of stock (Rupture, greyed, still tappable), pinned, selected, dynamic with reason chip | 176px (`size-tile-w`) wide one-tap tile; with `fluid` it takes 100 % of its grid cell (min width `size-tile-w`, same height): put fluid tiles in `<Grid min="size-tile-w">` for the dynamic and pinned zones so they fill 1024 to 1280 px without overlap (no separate zone component exists). `data-stock` carries the level. An `out` tile is never disabled: `onAdd` fires and the app opens a `Dialog` to confirm the sale (R-G5); it hides the reason chip. Pinned zone: `pinned`, never reordered by the system. Dynamic zone: always pass `reason` (and `reasonLabel` for a specific reason chip), show 12 to 18 tiles, never an out-of-stock tile. Reorder only when no ticket is open; no animation during a sale. |
| `TicketLine` | `name`, `detail`, `quantity?` (large pill before the name: « ×3 » or a weight string as read; the app should pass it so the count stands out), `total: number` (micro-euros, after line discount), `voided?`, `discount?` (micro-euros, hidden when it rounds to 0,00 €), `tare?`, `net?` (kg strings as read), `origin?`, `marker?` (text of an amber badge with icon, for example « Contrôle de stock »; hidden when cancelled), `onRemove?`, `selected?`, `onSelect?`, `actions?` (ReactNode) | selectable, selected (blush-soft ground, ink bar, check icon, `aria-pressed`, actions bar), active, cancelled (`voided`: struck, Annulée badge, no remove), with discount, bulk with tare and net weight, with origin, with marker | One ticket line. A cancelled line stays visible for the anti-fraud trace and is excluded from the panel total. With `onSelect` the name and detail form a button (48 px minimum, keyboard Enter and Space); `actions` (for example Remise ligne, Annuler la ligne) show under the line only while it is selected. A cancelled line is never selectable. For bulk lines pass `tare`, `net` and the weighed-label `origin` (already translated): shown as `Tare 0,412 kg · Net 0,742 kg · Origine : France`, never recomputed. |
| `TicketPanel` | `number`, `ticketNumber?` (fiscal number, shown in the header), `lines?: (TicketLineProps & {id?})[]`, `discount?` (micro-euros), `onPay?`, `onHold?`, `onDiscount?`, `onRemove?(index, id?)`, `selectedLineId?`, `onSelectLine?(id)` (lines also take `actions?`) | line selection, empty (disabled actions), with lines, with discount, with cancelled and bulk lines | Right column of the till (`size-ticket-w`). The header counts lines itself: « 0 ligne », « 1 ligne », « 2 lignes » (French singular for 0 and 1). Money props are integer micro-euros. Each line and the discount are rounded to the cent (half away from zero) for display, and the total is the sum of those rounded cents minus the rounded discount, so the displayed total equals the sum of the displayed lines in dev and in production, even for unaligned inputs. Cancelled lines (`voided`) are shown struck and excluded from total and count. A discount that rounds to 0,00 € is not shown. Lines accept an optional `id` used as the React key and handed back by `onRemove`. Selection: with `onSelectLine`, lines that have an `id` become selectable and `selectedLineId` marks the chosen one; the app owns the state and decides what a second touch does. This covers TicketTotal. |
| `ScaleReadout` | `product`, `weight?: string` or `grams?: number`, `tare?: string` or `tareGrams?: number`, `pricePerKg`, `total?` (micro-euros), `state?: stable|settling|disconnected`, `stable?` (legacy, false = settling), `onAdd?` (absent: no button), `actionLabel?` (default « Ajouter au ticket »), `onWeightDoubleClick?: () => void`. Also exports `formatGrams(grams)` | stable, settling (amber badge, solid frame, add disabled, total hidden, hint), disconnected (red badge, dashed frame, weight shown as a dash, add disabled, hint) | Inverse panel for the certified scale, `data-state` carries the state. Pass `weight` and `tare` as the exact strings read, or integer grams: `formatGrams` converts by exact integer division (742 gives `0,742`), no rounding anywhere (invariant 4). Validation is disabled unless `stable`. Without `onAdd` the button is not rendered (display only). `onWeightDoubleClick`: only when set, the weight value becomes a focusable `role=button` (`tabIndex 0`); double-click or Enter triggers it (typed weight entry on trial stores). Unset: plain, not focusable. This is the WeightReadout of the MVP list. |
| `TarePicker` | `containers: {id,label,tare}[]`, `value?` (controlled when set), `onChange?(id)` | selected (radio) | Saved containers for bulk sales, plus free tare entry. |
| `PaymentPanel` | `total` (micro-euros, cent-aligned), `methods?: (cash|card|cheque)[]` (all three), `defaultMethod?` (first of `methods`), `defaultReceived?`, `onValidate?(method, receivedMicros)` | cash short (validate disabled), cash change, card, cheque | Cash: quick amounts, keypad, change due. Card: amount to type on the stand-alone terminal (no terminal integration), validate with Paiement accepté. Cheque: amount check banner, validate with Chèque reçu. `methods` restricts and orders the offered methods (one method hides the selector). `defaultReceived` is bounded like the keypad (9 integer digits, 2 decimals; invalid gives empty) so the display and the parsed amount agree. The received string is parsed to integer cents (French comma, no float). `onValidate` gets the amount received in micro-euros: for cash what was keyed (may exceed the total, change = received minus due), for card and cheque the total. One-argument handlers still work. |
| `DayClose` | `date`, `sales: number` (ticket count), `lines: [string, number][]` (one row per payment method, micro-euros), `vat?: {rate, base, tax}[]` (one row per VAT rate, micro-euros), `expected`, `counted` (micro-euros), `onCountedChange?(micros)`, `gapDangerAt?` (5,00 €), `onClose?` | no gap (success), gap under threshold (warning), gap at or over threshold (danger, role alert, « important »), with or without counted-cash keypad, with or without VAT block, with or without close button (not due: no `onClose`, no button) | Daily Z closing. The payment total and the gap are computed from the cent-rounded displayed amounts, so two equal amounts never come with a gap. With `onCountedChange` a keypad enters the counted cash (whole cents, bounded like the keypad); the app stores the value and passes it back as `counted`. `onClose` renders the « Clôturer la journée » button; without it no button is rendered (Z not due yet, or day already closed). Once closed, the period is immutable. |
| `DiscountDialog` | `mode: percent|amount`, `value: string` (Numpad string), `onModeChange`, `onValueChange`, `preview?` (micro-euros, computed by the app), `error?`, `inline?`, `presets?: {id, label, mode, value}[]`, `onConfirm?(preset?: {id, label})`, `onCancel?` | percent, amount, empty (confirm disabled), refused (error, confirm disabled), preview, presets (chips between the mode switch and the keypad; a chip fills mode and value, stays pressed until the entry is edited; `onConfirm` receives the preset still in force) | Discount on the open ticket, built on `Dialog`, `SegmentedControl` and `Numpad` (% keypad stops at 3 integer digits). Controlled and presentational: the app computes the discount (store rules, maximum) and passes `preview` or `error`. Confirm reads « Appliquer −1,93 € ». |
| `HeldTicketList` | `tickets: {id, number, lines, total, heldAt}[]` (total in micro-euros, `heldAt` already formatted), `resumeDisabled?`, `onResume?(id)`, `onCancelTicket?(id)` | list, resume disabled, empty (EmptyState) | Tickets put on hold, in the order given (never reordered). Cancelling a held ticket is a new event in the app, confirm it with a `Dialog` first. |
| `RefundSelector` | `ticket`, `lines: {id, name, detail, unitAmount, sold, refunded?, weighed?, marker?}[]` (micro-euros), `value?`, `defaultValue?` (`Record<id, quantity>`), `onChange?(value)`, `onConfirm?(value)`, `amountOf?(lineId, qty) => micros`, `labels?: Partial<RefundSelectorLabels>` | nothing selected (action disabled), weighed line (checkbox, all or nothing), piece line (stepper up to what is left), already refunded (badge), selected total | Returns screen: choose lines and quantities of a past ticket. A weighed line is refunded whole, its weight is never edited. Without `amountOf`, row and total are the cent-rounded unit amount times quantity. With `amountOf` (integer micros, pro-rata rounded by the app, e.g. 2 of 3 paid 10,00 € = 6,67 €, 3 of 3 = 10,00 €) each row uses it and the total is the sum over selected lines. `labels` overrides the copy (`title`, `total`, `refundLine`, `quantityOf`, `alreadyRefunded`, `selectLines`, `confirm`; placeholders `{ticket}`, `{name}`, `{amount}`), French defaults. `marker` on a line is an amber badge with icon under the detail, same as `TicketLine.marker` (for example « Contrôle de stock »). Ticket lookup is a `SearchField` plus a `DataTable` with `onRow`, composed by the app. |

## Receiving

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `ScanField` | `state?: idle|matched|unknown`, `code?`, `message?`, `onScan?(code)`, `autoFocus?` (true), `inputRef?`, `labels?` (partial: idleTitle, idleHint, matchedTitle, unknownTitle, unknownHint, inputLabel, placeholder) | idle, matched, unknown | Scan target for receiving. Focuses its input on mount and after each scan so a HID scanner lands in it. `onScan` fires on Enter, then the input is cleared. This is the ScanInput of the MVP list. |
| `ReceptionLine` | `product`, `packaging`, `match?: alias|gtin|off|new|edit`, initial `packs?`, `lot?`, `dlc?`, `origin?`, `price?` (uncontrolled), or controlled `values?: {packs,lot,dlc,dlcKind:'DLC'|'DDM',origin,price}` + `onChange?(values)`, `prefilled?: (lot|dlc)[]`, `errors?: {packs?,lot?,dlc?,origin?,price?}`, `labels?` (partial map of every string), `confirmLabel?`, `disabled?`, `onConfirm?(values)`, `onCancel?` | match badge, prefilled hints, field errors, DLC/DDM toggle, disabled, controlled or uncontrolled | Prefilled line after a scan. Lot and DLC/DDM block validation for packaged products: pass `errors`. Validation (date format, required lot) stays in the app. Cancel button only appears with `onCancel`. |
| `BinCard` | `code`, `product`, `lot`, `dlc`, `filledAt`, `remaining: number`, `capacity: number`, `unit?: kg|pièce` (kg), `labels?` (partial: lot, dlc, filledAt, lowStock, remaining, refill, unitKg, unitPiece), `onRefill?` | normal, low stock under 20% | A bulk bin with its current lot and theoretical fill. Refilling with a new lot closes the previous one at that date. |

## Stock and traceability

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `DataTable` | `columns: {key,label,num?}[]`, `rows: Record<string, ReactNode>[]`, `caption?`, `onRow?(row)`, `rowLabel?(row) => string` | default, clickable rows (keyboard: Tab, Enter, Space, focus ring) | With `onRow`, each row has `tabIndex=0`, Enter and Space trigger it, `rowLabel` is its `aria-label`; a button, link or input inside a cell handles its own click and never triggers the row. Without `onRow` rows are unchanged. Register, stock and price history. Right-align numbers with `num`. Money cell recipe: `eur(micros)` for amounts, `eurPrecise(micros)` for unit costs and prices (story MoneyCells), in a `num` column. Scrolls sideways on tablets. Table of the MVP list. |
| `DlcBadge` | `days: number`, `date: string`, `threshold?` (3) | neutral, citrus J-n (days at or under threshold), danger Dépassée (days below 0) | Expiry date that escalates. Thresholds: 3 days fresh, 10 dry. This is the DlcChip of the MVP list and the lot indicator of LotCard. |
| `LotTrace` | `lot`, `product`, `supplier`, `received`, `events: {type: reception|fill|sale|loss, label, when, qty}[]`, `onExport?` | one marker per event type | Downstream history of a lot for recalls. Events are immutable; corrections appear as new events. |
| `StatCard` | `label`, `value: string`, `detail?`, `tone?: neutral|leaf|blush|lilac|amber` | one per tone | One figure for the manager overview, at most four per row. |

## Pricing and labels

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `PriceBreakdown` | `rows: [string,string][]`, `rounded: number` (micro-euros), `unit?`, `realMargin`, `targetMargin`, `floorPrice?` (micro-euros) | accepted, refused below `floorPrice` | Display only: compute with the shared pricing module and pass the results. Below `floorPrice` it refuses and shows the minimum. |
| `KeyValueList` | `items: {key, label, value: ReactNode, emphasis?}[]`, `density?: default|compact` | default, compact, emphasis row | Label and value pairs as a semantic `dl`/`dt`/`dd` on the `.kl-kv` style: muted label, bold value. `emphasis` styles a total row. Use it for detail panels (lot, origin, DLC) instead of ad hoc divs. Import `{ KeyValueList }` from `@kilo/design-system`. Presentational: format values before passing them. |
| `PriceReviewCard` | `product`, `cause`, `costChange`, `oldPrice?`, `newPrice` (micro-euros), `unit?`, `minPrice?` (floor, micro-euros), `refused?`, `defaultAdjusting?`, `defaultAdjustValue?`, `onAccept?`, `onAdjust?(price: number)` (micro-euros), `onIgnore?`, `labels?` (adds `none`) | default, adjusting (amount input, French comma, prefilled with the proposed price), floor refusal (under `minPrice`: « Prix minimal : 5,70 €/kg », `onAdjust` not called), refused (`refused` with `minPrice`: message, Accepter disabled) | Entry of the prix-a-valider queue. Without `oldPrice` (product with no price yet) the current price shows `labels.none` (default « aucun ») (cost moved more than 3%). No price applies until the manager accepts. Ajuster opens the amount input inside the card; Appliquer calls `onAdjust` with integer micro-euros only when the price is at or over `minPrice`. |
| `ShelfLabel` | `name`, `origin`, `price` (micro-euros), `unit?: kg|pièce`, `allergens`, `binCode?`, template options `widthMm?` (default 95), `heightMm?`, `fontScale?` (default 1), `logoSrc?`, `logoAlt?`, `fields?: {origin, allergens, qr}` (all shown by default), `labels?: {origin, allergens, vatSuffix}` | with or without QR, small paper with font scale, with logo and fewer fields | Shelf or bin label, always black on white. Props are the already computed fields of a label document; paper size and font scale reach CSS through `--kl-label-w`, `--kl-label-h`, `--kl-label-scale`. Name and price always print. Print CSS (`@media print`) drops the frame. Price per unit of measure and allergens are mandatory by law: hide them only when the template says so. Print from a frozen price snapshot. LabelPreview of the MVP list. |
| `WeighingLabel` | `name`, `weight: string`, `pricePerKg`, `total` (micro-euros), `dlc`, `lot`, then `itemCode` (5 digits) or `ean13` (exact 13-digit code), one of the two required (typed), template options (`widthMm?` default 74, `heightMm?`, `fontScale?`, `logoSrc?`, `logoAlt?`), `fields?: {weight, pricePerKg, dlc, lot, barcode}`, `labels?: {weight, pricePerKg, total, dlc, lot}` | default, narrow paper with fewer fields | EAN-13 carrying the price: prefix 21, 5-digit item code, 5-digit price in cents, check digit. The printed price and the barcode cents come from the same rounded integer (half-cent 1,005 € gives 1,01 € and `00101`). Without `ean13`, throws a RangeError above 999,99 € and when `itemCode` is not exactly 5 digits. With `ean13` (13 digits, valid check digit, for example from core `encodeEmbeddedEan13`) that exact code is printed, nothing is built, `itemCode` can be omitted and is not checked and no price limit applies; a malformed code or wrong check digit throws a RangeError. Use it so the printed barcode is the code the till parses. Name and total always print. Template options as ShelfLabel. Confirm the structure against the pilot shop scanner. |
| `RepackLabel` | `name`, `weight: string`, `price`, `pricePerKg` (micro-euros), `dlc`, `lot`, `ingredients`, `allergens`, template options (`widthMm?` default 74, `heightMm?`, `fontScale?`, `logoSrc?`, `logoAlt?`), `fields?: {weight, pricePerKg, dlc, lot, ingredients, allergens}`, `labels?: {weight, pricePerKg, price, ingredients, allergens, dlc, lot}` | default, wide paper with fewer fields | Full label for products repacked in store. Name and price always print. Template options as ShelfLabel. |
| `PrintQueueItem` | `product`, `type`, `reason`, `copies?`, `onCopiesChange?: (n) => void`, `copiesReadOnly?`, `status?: pending|printed|error`, `blocked?: string` (reason text), `onPrint?`, `labels?` | pending (Imprimer), printed (Réimprimer), error (Réessayer), blocked (amber ground, lock icon, reason such as « Prix à valider », no print button) | Row of the single print queue. Printing takes one tap. `blocked` wins over `status` and removes the print action: the item cannot be printed until the app clears the reason. `copies` is controlled when `onCopiesChange` is given (the stepper follows `copies`), otherwise the stepper is uncontrolled and `copies` is its initial value. `copiesReadOnly` shows « Exemplaires : n » with no stepper. |

## App layout primitives

Token-only layout containers so that app code never writes raw CSS values. All accept `className`, `id`, `data-testid`. Gaps and paddings take a step of the spacing scale (`1 2 3 4 5 6 8 10 12 16`, meaning `var(--space-N)`).

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `Stack` | `gap?: SpaceStep` (3), `children` | n/a | Vertical flow. |
| `Inline` | `gap?`, `wrap?` (true), `align?: center|start|end|stretch`, `justify?: start|between|center|end`, `children` | n/a | Horizontal flow, wraps by default. |
| `Grid` | `columns?: number`, `min?: SizeToken`, `gap?`, `children` | n/a | Equal columns: either a fixed `columns` count or as many as fit with each at least a size token wide (for example `min="size-tile-w"` for fluid `ProductTile`s, new token `size-tile-w` = 176px). |
| `Panel` | `title?`, `tone?: default|sunken`, `raised?`, `padding?: SpaceStep` (4), `children` | default, sunken (recessed zones), raised (card shadow) | Surface container for screen regions such as the pinned zone. |
| `PageLayout` | `nav?`, `top?`, `aside?`, `children` | with or without nav, top bar, aside | Till page frame: `SideNav` left, `TopBar` on top, content in the centre, `TicketPanel` as `aside`. |

## Additive API notes (K-DSY-001)

Non-breaking additions over the original hand-off, needed by the app:

- `SideNav`: `items` carry already translated labels (i18n keys are resolved by the caller); `DEFAULT_NAV` is exported.
- `TicketPanel`: each line may carry an `id` (React key, not rendered); `onRemove(index, id?)` returns it.
- `ProductTile`: accepts `data-testid`, `className`, `id`.
- Every component without DOM-attribute spread accepts `className`, `id`, `data-testid`.
- Event props use real React event types where the hand-off had `any` (`SearchField`, `Select`, `Checkbox`).

## Additive API notes (K-DSY-006)

Non-breaking additions for the M2 checkout:

- `PaymentMethod` gains `cheque`; `methods` restricts the offered methods; `defaultReceived` is bounded with `clampInput`.
- `ProductTile`: `reasonLabel`, `data-stock`. `ReasonTag`: `label`. `Dialog`: `confirmDisabled`.
- `TicketLine`: `discount`, `tare`, `net`, `origin`. `TicketPanel`: `ticketNumber`, no zero discount line.
- `ScaleReadout`: `state`, `grams`, `tareGrams`, `formatGrams`; `weight` and `total` are now optional.
- `DayClose`: `vat`, `onCountedChange`, `gapDangerAt`; the gap comes from displayed cents; the banner tone has three levels.
- New: `DiscountDialog`, `HeldTicketList`, `RefundSelector`. `isCentAligned` (unused) removed.

## Behaviour notes (K-DSY-011)

- `DayClose`: the « Clôturer la journée » button is rendered only when `onClose` is given. Without it no button is shown (Z not due, or already closed). API unchanged.

## Additive API notes (K-DSY-012)

For the M3 pricing and labels screens:

- `ShelfLabel`, `WeighingLabel`, `RepackLabel`: template options (`widthMm`, `heightMm`, `fontScale`, `logoSrc`, `logoAlt`), `fields` visibility, `labels` text overrides. Defaults reproduce the previous output (widths 95 mm and 74 mm replace the old 360 px and 280 px). No label size is fixed in CSS any more.
- `PrintQueueItem`: `blocked`, `labels`. `TicketLine`: `marker`.
- `PriceReviewCard` (behaviour change): `onAdjust` is now `(price: number) => void` and fires from the in-card amount form, not from the Ajuster button. New `minPrice`, `refused`, `defaultAdjusting`, `defaultAdjustValue`, `labels`. No app code used it at the time of the change.
- Tokens: `--text-size-<style>` (font size alone, same values as the `--text-*` shorthands) and `--text-size-legacy-13|17|20|24|26|52|88` for hand-off sizes that are not on the scale (kept to reproduce the visual output, not for new code). `kilo.css` no longer contains a raw `font-size` in px.

## MVP names to component mapping

| MVP list name | Use |
| --- | --- |
| ProductTile | `ProductTile` |
| ZoneGrid | `Grid` or `Inline` of `ProductTile`s inside a `Panel` (pinned zone `tone="sunken"`) |
| TicketLine, TicketTotal | `TicketLine`, `TicketPanel` (total and Encaisser included) |
| WeightReadout | `ScaleReadout` |
| PriceTag | price inside `ProductTile`, `eur()` for loose amounts |
| StockBadge | `Badge` (`tone="amber"` low, `tone="danger"` Rupture), or `ProductTile stock` |
| ScanInput | `ScanField` |
| LotCard | `BinCard` for bins, `LotTrace` for history, `DlcBadge` for expiry |
| DlcChip | `DlcBadge` |
| LabelPreview | `ShelfLabel`, `WeighingLabel`, `RepackLabel` |
| NumPad | `Numpad` |
| ConfirmDialog | `Dialog` |
| Toast, Table | `Toast`, `DataTable` |

## Additive API notes (K-DSY-013)

- `WeighingLabel`: `ean13` prints an exact code from core, no upper price limit.
- `PrintQueueItem`: `onCopiesChange` (controlled copies), `copiesReadOnly`.
- `ScaleReadout`: `actionLabel`. Behaviour change: without `onAdd` the action button is no longer rendered (it used to show disabled). The only app usage (`WeighPanel`) always passes `onAdd`.

## Additive API notes (K-DSY-014)

- `PriceReviewCard`: `oldPrice` optional, absent shows `labels.none` (default « aucun »).
- `RefundSelector`: line `marker?`, same look as `TicketLine.marker`.
- `WeighingLabel`: `itemCode` optional when `ean13` is given; one of the two is required by the type.
- New `AuditCheckRow` for the Conformité audit list. No indexed component covered a name, status, detail and action row.
- Parameter editor: no new component. A settings form is `Panel` (one per group) holding `TextField` (`inputMode="decimal"`, `suffix` for the unit, `hint`, `error` for inline validation, `required`), `Select` and `Toggle` (applies immediately, no save button). Numbers use the French comma, parsed by the app. Validate on blur or on save and state the way out in `error`.

## Additive API notes (K-DSY-015)

- New `AuditList`: `ul` wrapper for `AuditCheckRow`. Replaces the `Stack` currently wrapping the rows in `apps/desktop/src/features/compliance/AuditPanel.tsx`. Additive, no breaking change.
