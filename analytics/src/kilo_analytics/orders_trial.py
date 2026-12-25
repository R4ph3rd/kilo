"""Online order settings and sample orders of the pilot datasets (K-ANA-014). SYNTHETIC, seeded.

Called by `pilot.build`; uses its own RNG so the rest of the dataset stays byte-identical.
No personal data: placeholder names and phone numbers only.
"""
from __future__ import annotations

import random

from .orders import line_estimate

ENABLED = {"bulk": False, "greengrocer": True}
# status of each sample order, in order number order
STATUSES = {"bulk": ["placed", "accepted", "ready"], "greengrocer": ["placed", "placed", "accepted", "ready", "cancelled"]}
SLOT_MINUTES = 30
MIN_PREP_MINUTES = 120
MAX_DAYS_AHEAD = 3


def _hhmm(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def _next_open_day(hours: dict, day: int) -> int:
    while not hours[day % 7]:  # day 0 is a Monday
        day += 1
    return day


def build_orders(kind: str, seed: int, products: list[dict], cur_price: dict[str, int], store: dict, storefront: dict) -> dict:
    rng = random.Random(f"orders-{kind}-{seed}")
    online = {e["product"] for e in storefront["products"] if e["online"]}
    promo_categories = {c for o in storefront["offers"] if o["type"] == "percent" for c in o["scope"]["categories"]}
    # list price only: products under a percentage offer are left out, so the frozen price is the list price
    pool = [p for p in products if p["ref"] in online and p["category"] not in promo_categories]
    hours = store["hours"]
    samples = []
    for i, status in enumerate(STATUSES[kind]):
        slot_day = _next_open_day(hours, 0 if status in ("accepted", "ready") else 1 + i % 2)
        opening, closing = (int(v[:2]) * 60 + int(v[3:]) for v in hours[slot_day % 7])
        start = opening + SLOT_MINUTES * rng.randrange(2, (closing - opening) // SLOT_MINUTES)
        lines = []
        for p in rng.sample(pool, rng.randrange(2, 5)):
            by_weight = p["sale_unit"] == "kg"
            quantity = rng.choice([250, 500, 750, 1000]) if by_weight else 1000 * rng.randrange(1, 4)
            price = cur_price[p["ref"]]
            lines.append({"product": p["ref"], "kind": "weight" if by_weight else "unit", "quantity": quantity,
                          "label": p["name"], "vat_bps": p["vat_bps"], "unit_price_ttc_micros": price,
                          "list_price_ttc_micros": price, "estimated_micros": line_estimate(quantity, price)})
        samples.append({
            "ref": f"ord-{i + 1:03d}", "number": f"K-{9001 + i}", "synthetic": True,
            "customer": {"display_name": f"Client essai {i + 1}", "phone": f"00 00 00 00 {i + 1:02d}"},
            "status": status,
            "cancelled_by": "customer" if status == "cancelled" else None,
            "cancel_reason": "customer_request" if status == "cancelled" else None,
            "placed_day": -1, "placed_time": f"{17 + i % 3}:{rng.randrange(60):02d}:00",
            "slot_day": slot_day, "slot_start": _hhmm(start), "slot_end": _hhmm(start + SLOT_MINUTES),
            "lines": lines,
            "estimated_total_micros": sum(l["estimated_micros"] for l in lines),
        })
    return {
        "synthetic": True,
        "settings": {
            "key": "orders.settings",
            "value": {"enabled": ENABLED[kind], "slotMinutes": SLOT_MINUTES, "minPrepMinutes": MIN_PREP_MINUTES,
                      "maxDaysAhead": MAX_DAYS_AHEAD,
                      "openingHours": {str(k): (None if v is None else list(v)) for k, v in hours.items()}},
        },
        "samples": samples,
    }
