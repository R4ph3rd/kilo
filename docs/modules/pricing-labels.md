# Module: pricing and labels (PRC)

The selling price derives from the supplier parcel, the expected loss and the target margin. The manager validates, the system never applies a price alone.

## Owners and paths

- backend-builder: `packages/core/src/pricing/`, `packages/core/src/labels/`, `packages/db/` (price_rule, price_snapshot, label_template, print_job)
- frontend-builder: `apps/desktop/src/features/pricing/`, `apps/desktop/src/features/labels/`
- analysis-agent: reference implementation and golden vectors in `analytics/`

## Formulas

```
C       = P_parcel * (1 + f_approach) / (Q_net * (1 - p))
PV_HT   = C / (1 - m)
PV_TTC  = PV_HT * (1 + t)
```

C cost per kg or per unit, P parcel price excl. VAT, f approach costs, Q net quantity, p expected loss, m target margin rate (margin divided by selling price excl. VAT), t VAT. Round up to the store step (0.05 or 0.10 EUR).

## Golden examples (must be reproduced exactly)

| Case | Lentils (bulk) | Tomatoes (produce) |
| --- | --- | --- |
| Parcel | 10 kg at 38.00 EUR excl. VAT | 6 kg at 14.40 EUR excl. VAT |
| Loss | 2 % | 8 % |
| Cost | 3.88 EUR/kg | 2.61 EUR/kg |
| Target margin | 35 % | 30 % |
| VAT | 5.5 % | 5.5 % |
| Computed incl. VAT | 6.29 EUR/kg | 3.93 EUR/kg |
| Rounded | 6.30 EUR/kg | 3.95 EUR/kg |
| Margin after rounding | 35.1 % | 30.3 % |

## Margin rules

- Hierarchy: product rule, then category rule, then store default.
- A floor margin per rule. A price under the floor is refused at save, with the minimum price shown.
- At each delivery, a cost change above 3 percent creates a proposal in a "prices to validate" queue. The manager accepts, adjusts or ignores.
- A lot being sold keeps its price until the manager validates the new one.
- Full history of costs and prices with real margin per product and week.

## Label types (MVP)

| Type | Content | Trigger |
| --- | --- | --- |
| Shelf or bin | Name, origin, price incl. VAT per kg or unit, allergens, bin QR | Validated price, bin fill |
| Weighed | Name, net weight, price per kg, price to pay, DLC, lot, EAN-13 with embedded price | Weighing at register or shelf |
| Repackaged | Name, net weight, price, price per kg, DLC, lot, ingredients and allergens | Delivery with repackaging |

## Printing

One print queue. Each validated delivery and each validated price adds labels to redo. Templates are configurable (paper size, fonts, logo, fields), three shipped by default. Each printed label keeps its price snapshot. Rendering from HTML and CSS to image or PDF through the system driver in the MVP, native ZPL later.

## Acceptance (module level)

- Price from a parcel in under 10 seconds of user time.
- Real margin at or above target after rounding in 100 percent of golden and property tests, including zero loss, VAT change and floor hit.
- At least 50 pricing test cases, shared with the Python reference.

## Escalation triggers

Legal wording on labels (allergens, price per unit of measure) beyond the fields in this file. Printer model support. A missing design-system component (PriceTag, LabelPreview).
