# Component index

One row per exported component of `@kilo/design-system`. Read `RULES.md` first. Source of truth for props is `packages/design-system/src/components/<Name>/<Name>.tsx`; browse everything in Storybook (`pnpm --filter @kilo/design-system storybook`, port 6006).

```ts
import '@kilo/design-system/styles.css'; // once, in the app entry
import { Button, ProductTile, eur } from '@kilo/design-system';
```

The first column is parsed by `src/index.test.ts`: every exported component must have exactly one row, and every row must be exported. The internal helpers `Barcode`, `QrCode` and `ean13` are not part of the API. All components also take `className`, `id` and `data-testid` unless they spread DOM attributes already.

## Foundations

Icons, formatting and tokens.

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `Icon` | `name: IconName`, `size?: number` (20), `label?: string` | decorative (aria-hidden) or labelled (role img) | 44 Lucide line icons (ISC), stroke `currentColor`. 20px in buttons, 24px in navigation. Pass `label` only when the icon stands alone. Includes `external`, `log-in`, `log-out`, `edit` (pencil), `eye`. `IconName` and `iconNames` are exported. |
| `eur` | `eur(micros: number): string`. Helpers: `MICROS_PER_EUR`, `MICROS_PER_CENT`, `microsToCents`, `centsToMicros`, `parseCents(numpadString)`, `centsToInput(cents)` | n/a | Display formatter: integer micro-euros in, `6,30 €` out (half rounded away from zero to the cent, integer arithmetic, non-breaking spaces, French grouping). Throws on a non-integer. Use it for every amount shown. Money props are integer micro-euros. |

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
| `SearchField` | `placeholder?`, any input attribute (`value`, `onChange`) | default, focus | Pill search input for names. HID scanners type like a keyboard: route scans to ScanField. |
| `Select` | `label: string`, `options: string[] \| {value,label}[]`, `value?` (matches the option value), `hint?`, any select attribute | default, focus, disabled | Native select for short known lists (supplier, VAT rate). Use `{value,label}` when the stored id differs from the shown text. |
| `QuantityStepper` | `value?`, `defaultValue?` (1), `min?` (0), `max?` (999), `onChange?(n)`, `label?` | minus disabled at min, plus disabled at max | Units, parcel count, label copies. Weights come from the scale, never from a stepper. |
| `Toggle` | `label: string`, `checked?`, `defaultChecked?`, `onChange?(v)`, `disabled?` | off, on, disabled; role switch | Immediate on/off setting, no save button. |
| `Checkbox` | `label: string`, any input attribute (`checked`, `defaultChecked`, `onChange`) | unchecked, checked, focus, disabled | Multiple selection in a form validated afterwards. |
| `Numpad` | `value?`, `defaultValue?`, `onChange?(v: string)`, `unit?` (€), `label?`, `decimals?` (2), `maxIntegerDigits?` (9), `mask?` (false), `allowDecimal?` (true), `maxLength?`, `onSubmit?(v)`, `maskedCountLabel?(n: number): string` (French default `N caractère(s) saisi(s)`), `deleteLabel?` (`Effacer`) | empty (shows 0), decimal comma, decimals limit, integer digits limit, delete, masked, integer only, maxLength reached | Touch keypad with 56px keys and the French decimal comma. Free amount, cash received, manual tare. Never edits a weight read from the scale. Value is a string such as `4,50`. PIN entry: `mask allowDecimal={false} maxLength={n}`, the display shows bullets only with an accessible label giving the count, never the digits (`onChange` still gets the real value). `allowDecimal={false}` swaps the comma key for an empty cell. Physical keyboard while the display or pad has focus: digits, Backspace, Enter (calls `onSubmit`), comma or period when decimals are allowed. |

## Feedback

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `Badge` | `tone?: neutral|leaf|blush|lilac|citrus|amber|info|danger`, `icon?`, `children` | one per tone | Short uppercase status with squared corners. Always carries a word. |
| `ReasonTag` | `reason: top|new|expiring` | top (blush), new (leaf), expiring (citrus) | Why a tile sits in the dynamic zone. Icon plus words. |
| `Banner` | `tone?: info|success|warning|danger`, `title`, `children?`, `action?` | info, success, warning, danger (role alert) | Persistent in-page message. State the fact first, then the figure or the way out. |
| `Toast` | `children`, `actionLabel?`, `onAction?`, `icon?` | with or without action | Brief confirmation on an inverse pill; dismiss after 4 seconds (the app owns the timer). Never over Encaisser, never for errors that need a decision. |
| `Dialog` | `title`, `children`, `confirmLabel`, `cancelLabel?` (Annuler), `danger?`, `inline?`, `onConfirm?`, `onCancel?` | modal with scrim, inline, danger | Blocking confirmation (rupture sale, void, day close). Escape calls `onCancel`. In the modal form focus moves to the first button (Annuler) on open, Tab is trapped inside, and focus returns to the opener on close. This is the ConfirmDialog of the MVP list. |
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
| `ProductTile` | `name`, `price: number` (micro-euros), `unit?` (kg), `category?: bulk|produce|fruit|dry`, `image?`, `reason?: top|new|expiring`, `stock?: ok|low|out`, `pinned?`, `selected?`, `onAdd?`, plus `className`, `id`, `data-testid` | normal, low stock, out of stock (Rupture, greyed, still tappable), pinned, selected, dynamic with reason chip | 176px wide one-tap tile. Pinned zone: `pinned`, never reordered by the system. Dynamic zone: always pass `reason`, show 12 to 18 tiles, never an out-of-stock tile. Reorder only when no ticket is open; no animation during a sale. |
| `TicketLine` | `name`, `detail`, `total: number` (micro-euros), `voided?`, `onRemove?` | active, voided (struck, Annulée badge, no remove) | One ticket line. A voided line stays visible for the anti-fraud trace. |
| `TicketPanel` | `number`, `lines?: (TicketLineProps & {id?})[]`, `discount?` (micro-euros), `onPay?`, `onHold?`, `onDiscount?`, `onRemove?(index, id?)` | empty (disabled actions), with lines, with discount | Right column of the till (`size-ticket-w`). Money props are integer micro-euros. Each line and the discount are rounded to the cent (half away from zero) for display, and the total is the sum of those rounded cents minus the rounded discount, so the displayed total equals the sum of the displayed lines in dev and in production, even for unaligned inputs. Voided lines excluded. Lines accept an optional `id` used as the React key and handed back by `onRemove`. This covers TicketTotal. |
| `ScaleReadout` | `product`, `weight: string`, `tare?: string`, `pricePerKg`, `total` (both micro-euros), `stable?` (true), `onAdd?` | stable, settling (add disabled, total hidden) | Inverse panel for the certified scale. Pass `weight` and `tare` as the exact strings read: the UI never rounds or recomputes them. This is the WeightReadout of the MVP list. |
| `TarePicker` | `containers: {id,label,tare}[]`, `value?` (controlled when set), `onChange?(id)` | selected (radio) | Saved containers for bulk sales, plus free tare entry. |
| `PaymentPanel` | `total` (micro-euros, cent-aligned), `defaultMethod?: cash|card`, `defaultReceived?`, `onValidate?(method)` | cash short (validate disabled), cash change, card | Cash: quick amounts, keypad, change due. Card: amount to type on the stand-alone terminal. Validation stays disabled while cash is missing. The received string from the keypad is parsed to integer cents (French comma, no float, max 9 integer digits and 2 decimals, so it never throws). |
| `DayClose` | `date`, `sales: number` (ticket count), `lines: [string, number][]` (micro-euros), `expected`, `counted` (micro-euros), `onClose?` | no gap (success), gap (warning) | Daily Z closing. The payment total is the sum of the cent-rounded displayed lines, so it equals the displayed lines in dev and production. Once closed, the period is immutable. |

## Receiving

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `ScanField` | `state?: idle|matched|unknown`, `code?`, `message?`, `onScan?(code)`, `autoFocus?` (true), `inputRef?`, `labels?` (partial: idleTitle, idleHint, matchedTitle, unknownTitle, unknownHint, inputLabel, placeholder) | idle, matched, unknown | Scan target for receiving. Focuses its input on mount and after each scan so a HID scanner lands in it. `onScan` fires on Enter, then the input is cleared. This is the ScanInput of the MVP list. |
| `ReceptionLine` | `product`, `packaging`, `match?: alias|gtin|off|new|edit`, initial `packs?`, `lot?`, `dlc?`, `origin?`, `price?` (uncontrolled), or controlled `values?: {packs,lot,dlc,dlcKind:'DLC'|'DDM',origin,price}` + `onChange?(values)`, `prefilled?: (lot|dlc)[]`, `errors?: {packs?,lot?,dlc?,origin?,price?}`, `labels?` (partial map of every string), `confirmLabel?`, `disabled?`, `onConfirm?(values)`, `onCancel?` | match badge, prefilled hints, field errors, DLC/DDM toggle, disabled, controlled or uncontrolled | Prefilled line after a scan. Lot and DLC/DDM block validation for packaged products: pass `errors`. Validation (date format, required lot) stays in the app. Cancel button only appears with `onCancel`. |
| `BinCard` | `code`, `product`, `lot`, `dlc`, `filledAt`, `remaining: number`, `capacity: number`, `unit?: kg|pièce` (kg), `labels?` (partial: lot, dlc, filledAt, lowStock, remaining, refill, unitKg, unitPiece), `onRefill?` | normal, low stock under 20% | A bulk bin with its current lot and theoretical fill. Refilling with a new lot closes the previous one at that date. |

## Stock and traceability

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `DataTable` | `columns: {key,label,num?}[]`, `rows: Record<string, ReactNode>[]`, `caption?`, `onRow?(row)` | default, clickable rows | Register, stock and price history. Right-align numbers with `num`. Scrolls sideways on tablets. Table of the MVP list. |
| `DlcBadge` | `days: number`, `date: string`, `threshold?` (3) | neutral, citrus J-n (days at or under threshold), danger Dépassée (days below 0) | Expiry date that escalates. Thresholds: 3 days fresh, 10 dry. This is the DlcChip of the MVP list and the lot indicator of LotCard. |
| `LotTrace` | `lot`, `product`, `supplier`, `received`, `events: {type: reception|fill|sale|loss, label, when, qty}[]`, `onExport?` | one marker per event type | Downstream history of a lot for recalls. Events are immutable; corrections appear as new events. |
| `StatCard` | `label`, `value: string`, `detail?`, `tone?: neutral|leaf|blush|lilac|amber` | one per tone | One figure for the manager overview, at most four per row. |

## Pricing and labels

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `PriceBreakdown` | `rows: [string,string][]`, `rounded: number` (micro-euros), `unit?`, `realMargin`, `targetMargin`, `floorPrice?` (micro-euros) | accepted, refused below `floorPrice` | Display only: compute with the shared pricing module and pass the results. Below `floorPrice` it refuses and shows the minimum. |
| `PriceReviewCard` | `product`, `cause`, `costChange`, `oldPrice`, `newPrice` (micro-euros), `unit?`, `onAccept?`, `onAdjust?`, `onIgnore?` | default | Entry of the prix-a-valider queue (cost moved more than 3%). No price applies until the manager accepts. |
| `ShelfLabel` | `name`, `origin`, `price` (micro-euros), `unit?: kg|pièce`, `allergens`, `binCode?` | with or without QR | Shelf or bin label, always black on white. Price per unit of measure and allergens are mandatory. Print from a frozen price snapshot. LabelPreview of the MVP list. |
| `WeighingLabel` | `name`, `weight: string`, `pricePerKg`, `total` (micro-euros), `dlc`, `lot`, `itemCode` | default | EAN-13 carrying the price: prefix 21, 5-digit item code, 5-digit price in cents, check digit. The printed price and the barcode cents come from the same rounded integer (half-cent 1,005 € gives 1,01 € and `00101`). Throws a RangeError above 999,99 € and when `itemCode` is not exactly 5 digits. Confirm the structure against the pilot shop scanner. |
| `RepackLabel` | `name`, `weight: string`, `price`, `pricePerKg` (micro-euros), `dlc`, `lot`, `ingredients`, `allergens` | default | Full label for products repacked in store. |
| `PrintQueueItem` | `product`, `type`, `reason`, `copies?`, `status?: pending|printed|error`, `onPrint?` | pending (Imprimer), printed (Réimprimer), error (Réessayer) | Row of the single print queue. Printing takes one tap. |

## App layout primitives

Token-only layout containers so that app code never writes raw CSS values. All accept `className`, `id`, `data-testid`. Gaps and paddings take a step of the spacing scale (`1 2 3 4 5 6 8 10 12 16`, meaning `var(--space-N)`).

| Component | Props | States | Usage notes |
| --- | --- | --- | --- |
| `Stack` | `gap?: SpaceStep` (3), `children` | n/a | Vertical flow. |
| `Inline` | `gap?`, `wrap?` (true), `align?: center|start|end|stretch`, `justify?: start|between|center|end`, `children` | n/a | Horizontal flow, wraps by default. |
| `Grid` | `columns?: number`, `min?: SizeToken`, `gap?`, `children` | n/a | Equal columns: either a fixed `columns` count or as many as fit with each at least a size token wide (for example `min="size-ticket-w"`). |
| `Panel` | `title?`, `tone?: default|sunken`, `raised?`, `padding?: SpaceStep` (4), `children` | default, sunken (recessed zones), raised (card shadow) | Surface container for screen regions such as the pinned zone. |
| `PageLayout` | `nav?`, `top?`, `aside?`, `children` | with or without nav, top bar, aside | Till page frame: `SideNav` left, `TopBar` on top, content in the centre, `TicketPanel` as `aside`. |

## Additive API notes (K-DSY-001)

Non-breaking additions over the original hand-off, needed by the app:

- `SideNav`: `items` carry already translated labels (i18n keys are resolved by the caller); `DEFAULT_NAV` is exported.
- `TicketPanel`: each line may carry an `id` (React key, not rendered); `onRemove(index, id?)` returns it.
- `ProductTile`: accepts `data-testid`, `className`, `id`.
- Every component without DOM-attribute spread accepts `className`, `id`, `data-testid`.
- Event props use real React event types where the hand-off had `any` (`SearchField`, `Select`, `Checkbox`).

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
