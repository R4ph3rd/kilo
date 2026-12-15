# Shared format: checkout golden vectors (K-ANA-003 writes, K-POS-001 reads)

`analytics/fixtures/checkout_vectors.json`:

```json
{
  "version": 1,
  "rounding": "line totals: half up to the cent (10_000 micros); weight never rounded",
  "cases": [
    {
      "id": "weight-tomatoes-1",
      "note": "free text",
      "lines": [
        { "kind": "unit", "productId": "p1", "quantityMilli": 2000, "unitPriceMicros": 1500000, "vatBps": 550 },
        { "kind": "weight", "productId": "p2", "grossGrams": 1234, "tareGrams": 0, "pricePerKgMicros": 3950000, "vatBps": 550 },
        { "kind": "free", "categoryId": "c1", "amountMicros": 2500000, "vatBps": 2000 },
        { "kind": "label_price", "productId": "p3", "amountMicros": 7990000, "vatBps": 550 },
        { "kind": "label_weight", "productId": "p4", "grams": 1250, "pricePerKgMicros": 2990000, "vatBps": 550 }
      ],
      "cancelledLineIndexes": [],
      "discount": { "type": "percent", "bps": 1000 } ,
      "payments": [ { "method": "cash", "amountMicros": 20000000 } ],
      "expected": {
        "lineTotalsMicros": [3000000, 4870000, 2500000, 7990000, 3740000],
        "discountMicros": 0,
        "totalMicros": 0,
        "vat": [ { "vatBps": 550, "baseHtMicros": 0, "vatMicros": 0, "ttcMicros": 0 } ],
        "changeMicros": 0,
        "error": null
      }
    }
  ]
}
```

- `discount` is `null`, `{type:"percent",bps}` or `{type:"amount",amountMicros}` (ticket level). A line-level discount is `"discount"` inside a line object, same shape.
- `expected.error` is a string code when the case must be rejected (e.g. `tare_exceeds_gross`, `discount_exceeds_total`, `insufficient_payment`, `negative_amount`), with the other expected fields null.
- All amounts are integer micros, weights integer grams, piece quantities integer milli-units. No floats anywhere in the file.
- Rounding rules (human default, see plan): weight × €/kg rounded half up to the cent; a ticket discount is spread across VAT rates pro rata to their TTC totals, the remainder cent on the largest rate; VAT is extracted from TTC per rate (`ht = round_half_up(ttc × 10000 / (10000 + bps))`, `vat = ttc − ht`); change only from cash.
