"""Reference implementation of the POS dynamic score (oracle for packages/core/src/pos).

score = w_pop*popularity + w_arr*arrival + w_clr*clearance   (0.5 / 0.3 / 0.2)

All arithmetic is exact (Fraction); outputs are quantised to 1e-6 ROUND_HALF_EVEN
strings. Ordering uses the exact score. See README "Rule interpretations".
"""

from __future__ import annotations

from decimal import ROUND_HALF_EVEN, Decimal
from fractions import Fraction

MICRO = Decimal("0.000001")
DEFAULT_WEIGHTS = {"pop": "0.5", "arr": "0.3", "clr": "0.2"}
THRESHOLD_DAYS = {"fresh": Fraction(3), "dry": Fraction(10)}
ARRIVAL_WINDOW_H = Fraction(72)
COLD_START_DAYS = 14
WEEKDAY_MIN_HISTORY_DAYS = 56
WEEKDAY_CAP = (Fraction(1, 2), Fraction(2))
RECENT_DAYS = 3
RECENT_WEIGHT = 2
WINDOW_DAYS = 14


def _f(x) -> Fraction:
    return Fraction(Decimal(str(x)))


def _q(x: Fraction) -> str:
    return str((Decimal(x.numerator) / Decimal(x.denominator)).quantize(MICRO, rounding=ROUND_HALF_EVEN))


def arrival_score(hours_since_delivery) -> Fraction:
    if hours_since_delivery is None:
        return Fraction(0)
    h = _f(hours_since_delivery)
    return min(Fraction(1), max(Fraction(0), 1 - h / ARRIVAL_WINDOW_H))


def clearance_score(days_to_dlc, dlc_class: str) -> Fraction:
    if days_to_dlc is None:
        return Fraction(0)
    d, thr = _f(days_to_dlc), THRESHOLD_DAYS[dlc_class]
    if d >= thr:
        return Fraction(0)
    if d <= 0:
        return Fraction(1)
    return 1 - d / thr


def weighted_quantity(qty_last_14: list, weekday_avg, daily_avg, history_days: int) -> Fraction:
    """qty_last_14: most recent complete day first. Last 3 days weight 2, others 1."""
    if len(qty_last_14) != WINDOW_DAYS:
        raise ValueError("qty_last_14 must hold 14 values")
    q = Fraction(0)
    for i, v in enumerate(qty_last_14):
        q += _f(v) * (RECENT_WEIGHT if i < RECENT_DAYS else 1)
    if history_days > WEEKDAY_MIN_HISTORY_DAYS and weekday_avg is not None and daily_avg is not None:
        da = _f(daily_avg)
        if da > 0:
            factor = min(WEEKDAY_CAP[1], max(WEEKDAY_CAP[0], _f(weekday_avg) / da))
            q *= factor
    return q


def score_products(inputs: dict) -> dict:
    """inputs: store_history_days, optional weights, optional n, products[].

    Returns {"products": [...in input order...], "dynamic": [ids]}.
    """
    w = {**DEFAULT_WEIGHTS, **inputs.get("weights", {})}
    w_pop, w_arr, w_clr = _f(w["pop"]), _f(w["arr"]), _f(w["clr"])
    hist = int(inputs["store_history_days"])
    cold = hist < COLD_START_DAYS
    prods = inputs["products"]
    eligible = {p["id"]: _f(p["stock_qty"]) > 0 for p in prods}

    # popularity, per category, over eligible products only
    pop: dict[str, Fraction] = {}
    cats: dict[str, list[dict]] = {}
    for p in prods:
        if eligible[p["id"]]:
            cats.setdefault(p["category"], []).append(p)
    for members in cats.values():
        if cold:
            order = sorted(
                members,
                key=lambda p: (
                    p.get("hours_since_delivery") is None,
                    _f(p["hours_since_delivery"]) if p.get("hours_since_delivery") is not None else 0,
                    p["id"],
                ),
            )
            n = len(order)
            for r, p in enumerate(order):
                pop[p["id"]] = Fraction(1) if n == 1 else 1 - Fraction(r, n - 1)
        else:
            raw = {
                p["id"]: weighted_quantity(p["qty_last_14"], p.get("weekday_avg"), p.get("daily_avg"), hist)
                for p in members
            }
            mx = max(raw.values())
            for pid, v in raw.items():
                pop[pid] = Fraction(0) if mx == 0 else v / mx

    rows, exact = [], {}
    for p in prods:
        pid = p["id"]
        if not eligible[pid]:
            rows.append({"id": pid, "eligible": False, "popularity": None, "arrival": None,
                         "clearance": None, "score": None})
            continue
        a = arrival_score(p.get("hours_since_delivery"))
        c = clearance_score(p.get("days_to_dlc"), p["dlc_class"])
        s = w_pop * pop[pid] + w_arr * a + w_clr * c
        exact[pid] = s
        rows.append({"id": pid, "eligible": True, "popularity": _q(pop[pid]), "arrival": _q(a),
                     "clearance": _q(c), "score": _q(s)})
    n_slots = int(inputs.get("n", 18))
    if not 12 <= n_slots <= 18:
        raise ValueError("n must be within 12..18")
    ranked = sorted(exact, key=lambda pid: (-exact[pid], pid))
    return {"products": rows, "dynamic": ranked[:n_slots]}


def select_dynamic(products: list[dict], n: int = 18, store_history_days: int = 365, weights: dict | None = None) -> list[str]:
    inp = {"store_history_days": store_history_days, "products": products, "n": n}
    if weights:
        inp["weights"] = weights
    return score_products(inp)["dynamic"]
