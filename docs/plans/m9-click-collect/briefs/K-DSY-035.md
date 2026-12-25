# K-DSY-035 Checkout, account and order components

- Owner: design-system-agent · sonnet · Wave 1 · Paths: `packages/design-system/`, `docs/design-system/`.

## Components (indexed, storybook stories desktop and mobile, tests, INDEX rows)

Storefront:
1. `CheckoutForm` layout pieces: contact block (name, phone, optional email), consent checkbox with a link slot and a « Décision provisoire » hint slot, « Paiement au retrait en magasin » note, submit button with loading and error states. Built from existing primitives (TextField, Checkbox or equivalent, Button, Banner); add missing primitives only if needed.
2. `SlotPicker`: days as a horizontal scroller of chips, then time slots grid; disabled and selected states; keyboard accessible; touch targets ≥ 48 px.
3. `OrderSummary`: lines with cut-out thumb (or tint placeholder, D10 of M8), quantity or requested weight with « estimé » for bulk, estimated total, slot.
4. `OrderStatusTimeline`: placed, accepted, ready, collected (or cancelled) with times; current step highlighted; order number large (« K-4821 »).
5. `AuthCard`: sign in / create account tabs (SegmentedControl), email + password fields, error banner; « Commander sans compte » secondary action.
6. `AccountOrdersList`: past orders with status chips.

Desktop till:
7. `OrderCard`: number, customer display name slot, slot time, line count, estimated total, status chip, primary action per status (Accepter, Marquer prête, Encaisser), secondary (Annuler); « nouveau » highlight.
8. `OrderQueue` layout: columns or segmented tabs (À accepter, En préparation, Prêtes), empty states; a nav badge count on `SideNav` items (new prop if missing).
9. `OrderDetail` content for the existing Dialog: lines with « indisponible » toggle per line, contact block (phone shown with a call link slot).

Rules: tokens only, no hardcoded values, i18n-free components (labels via props), fr examples in stories. Screenshots at deviceScaleFactor 1 of the checkout story at 390 and 1280 and the queue story at 1280 (outside git) that you look at.

## Acceptance

DS tests, typecheck, lint, `pnpm exec prettier --check packages/design-system docs/design-system`, storybook build.
