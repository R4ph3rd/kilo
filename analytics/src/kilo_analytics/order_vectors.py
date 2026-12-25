"""Golden vectors of orders (K-ANA-014), consumed by packages/core/src/orders/vectors.test.ts.

Run:  uv run python -m kilo_analytics.order_vectors   (writes fixtures/golden/orders.json)

Hand-designed cases (the name carries the id and the rationale) plus seeded random carts.
SYNTHETIC: invented products and prices.
"""
from __future__ import annotations

import json
import random
from pathlib import Path

from .orders import available_slots, evaluate

SEED = 20261225
RANDOM_CASES = 12
PATH = Path(__file__).resolve().parents[2] / "fixtures" / "golden" / "orders.json"

WEEK = {"0": None, "1": ["08:00", "19:30"], "2": ["08:00", "19:30"], "3": ["08:00", "19:30"],
        "4": ["08:00", "19:30"], "5": ["08:00", "19:30"], "6": ["08:00", "13:00"]}


def settings(**over) -> dict:
    return {"enabled": True, "slotMinutes": 60, "minPrepMinutes": 120, "maxDaysAhead": 1, "openingHours": WEEK, **over}


def product(pid: str, unit: str, price: int, *, promo: int | None = None, availability: str = "in_stock") -> dict:
    p = {"id": pid, "name": f"Produit {pid}", "description": "", "categoryId": "x", "unit": unit,
         "priceTtcMicros": price, "availability": availability, "featured": False, "sortRank": None,
         "vatBps": 550, "priceSnapshotId": f"snap-{pid}"}
    if promo is not None:
        p["promo"] = {"priceTtcMicros": promo, "percentBps": round((price - promo) * 10_000 / price), "offerId": "offer-1"}
    return p


PRODUCTS = [
    product("jam", "piece", 3_900_000),
    product("honey", "piece", 7_450_000, promo=6_350_000),
    product("lentils", "kg", 4_350_000),
    product("oats", "kg", 3_350_000, promo=2_850_000),
    product("saffron", "kg", 9_999_950_000),
    product("odd", "kg", 1_999_999),
    product("half", "kg", 50_000),
    product("tiny", "piece", 5_000),
    product("low", "piece", 1_200_000, availability="low"),
    product("out", "piece", 2_000_000, availability="out"),
    product("free", "piece", 0),
] + [product(f"item-{i:02d}", "piece", 100_000 + 10_000 * i) for i in range(1, 52)]


def storefront(cfg: dict, ids: list[str], now: str) -> dict:
    by_id = {p["id"]: p for p in PRODUCTS}
    return {"store": {"name": "Magasin d'essai", "address": "", "phone": "", "hours": "", "pickupInfo": ""},
            "categories": [], "banners": [], "offers": [], "generatedAt": now,
            "products": [by_id[i] for i in ids], "ordering": cfg}


def unit(pid: str, pieces: int) -> dict:
    return {"productId": pid, "kind": "unit", "quantity": pieces * 1000}


def weight(pid: str, grams: int) -> dict:
    return {"productId": pid, "kind": "weight", "quantity": grams}


def slot(start: str, end: str) -> dict:
    return {"start": start, "end": end}


def build(seed: int = SEED) -> dict:
    cases: list[dict] = []

    def add(rationale: str, lines: list, now: str = "2026-12-24T09:00:00.000Z", cfg: dict | None = None,
            chosen="first", known: list[str] | None = None) -> None:
        """`chosen`: "first" or "last" listed slot, or an explicit slot."""
        cfg = cfg or settings()
        ids = known if known is not None else sorted({l["productId"] for l in lines if isinstance(l, dict)
                                                      and isinstance(l.get("productId"), str) and l["productId"] != "nope"})
        if isinstance(chosen, str):
            listed = available_slots(cfg, now)
            chosen = listed[0 if chosen == "first" else -1]
        sf = storefront(cfg, ids, now)
        request = {"lines": lines, "slot": chosen}
        cases.append({"name": f"ord-{len(cases) + 1:03d} {rationale}", "storefront": sf, "request": request,
                      "now": now, "expected": evaluate(sf, request, now)})

    one = [unit("jam", 1)]
    # totals and price snapshots
    add("one unit line", one)
    add("several pieces", [unit("jam", 3)])
    add("one bulk line, estimate on requested grams", [weight("lentils", 500)])
    add("unit and bulk lines", [unit("jam", 2), weight("lentils", 750)])
    add("promo price is the frozen price of a unit line", [unit("honey", 2)])
    add("promo price is the frozen price of a bulk line, half a cent rounds up", [weight("oats", 750)])
    add("promo and regular lines together", [unit("honey", 1), unit("jam", 1), weight("oats", 200), weight("lentils", 100)])
    add("exactly half a cent rounds up", [weight("half", 100)])
    add("each line is rounded before summing", [weight("half", 100), unit("tiny", 1), weight("lentils", 130)])
    add("half a cent on a piece price", [unit("tiny", 1)])
    add("price just under a euro step", [weight("odd", 1000)])
    add("large price stays exact", [weight("saffron", 9999)])
    add("free product totals zero", [unit("free", 2)])
    add("low stock can be ordered", [unit("low", 1)])
    # limits
    add("minimum weight 100 g", [weight("lentils", 100)])
    add("maximum weight 10 kg", [weight("lentils", 10_000)])
    add("below minimum weight", [weight("lentils", 99)])
    add("above maximum weight", [weight("lentils", 10_001)])
    add("50 pieces is the maximum", [unit("jam", 50)])
    add("51 pieces refused", [unit("jam", 51)])
    add("zero pieces refused", [unit("jam", 0)])
    add("negative weight refused", [weight("lentils", -500)])
    add("fraction of a piece refused", [{"productId": "jam", "kind": "unit", "quantity": 1500}])
    add("non integer grams refused", [{"productId": "lentils", "kind": "weight", "quantity": 250.5}])
    add("50 lines is the maximum", [unit(f"item-{i:02d}", 1) for i in range(1, 51)])
    add("51 lines refused", [unit(f"item-{i:02d}", 1) for i in range(1, 52)])
    add("empty order", [], known=["jam"])
    # line errors
    add("unknown product", [unit("nope", 1)])
    add("out of stock", [unit("out", 1)])
    add("bulk product ordered by piece", [unit("lentils", 1)])
    add("piece product ordered by weight", [weight("jam", 500)])
    add("duplicate product", [unit("jam", 1), unit("jam", 2)])
    add("unknown kind", [{"productId": "jam", "kind": "box", "quantity": 1000}])
    add("errors listed in line order, slot error last",
        [unit("nope", 1), weight("lentils", 50), unit("out", 1)],
        chosen=slot("2026-12-24T09:00:00.000Z", "2026-12-24T10:00:00.000Z"))
    # disabled, closed days, preparation delay, days ahead
    add("ordering disabled, slots still listed", one, cfg=settings(enabled=False))
    add("closed Monday skipped, first slot is Tuesday", one, now="2026-12-27T13:00:00.000Z", cfg=settings(maxDaysAhead=2))
    add("asked for a slot on the closed Monday", one, now="2026-12-27T13:00:00.000Z", cfg=settings(maxDaysAhead=2),
        chosen=slot("2026-12-28T09:00:00.000Z", "2026-12-28T10:00:00.000Z"))
    add("slot starting exactly after the preparation delay", one, now="2026-12-24T08:00:00.000Z",
        chosen=slot("2026-12-24T10:00:00.000Z", "2026-12-24T11:00:00.000Z"))
    add("one minute too late for that slot", one, now="2026-12-24T08:01:00.000Z",
        chosen=slot("2026-12-24T10:00:00.000Z", "2026-12-24T11:00:00.000Z"))
    add("preparation delay longer than the day moves to tomorrow", one, cfg=settings(minPrepMinutes=720))
    add("last bookable day", one, cfg=settings(maxDaysAhead=3), chosen="last")
    add("one day beyond the booking horizon", one, cfg=settings(maxDaysAhead=1),
        chosen=slot("2026-12-26T09:00:00.000Z", "2026-12-26T10:00:00.000Z"))
    add("today only, after closing: no slot", one, now="2026-12-24T19:00:00.000Z", cfg=settings(maxDaysAhead=0),
        chosen=slot("2026-12-25T07:00:00.000Z", "2026-12-25T08:00:00.000Z"))
    add("slot longer than the last gap is not offered", one, cfg=settings(slotMinutes=45, maxDaysAhead=0))
    add("start matches but end does not", one, chosen=slot("2026-12-24T11:00:00.000Z", "2026-12-24T11:30:00.000Z"))
    add("same instants written without milliseconds", one, chosen=slot("2026-12-24T11:00:00Z", "2026-12-24T12:00:00Z"))
    # daylight saving, midnight
    add("spring forward (29 March 2026): UTC offset changes between Saturday and Sunday", one,
        now="2026-03-28T13:00:00.000Z", chosen="last")
    add("Saturday winter slot no longer valid with the summer offset", one, now="2026-03-28T05:00:00.000Z",
        chosen=slot("2026-03-28T06:00:00.000Z", "2026-03-28T07:00:00.000Z"))
    add("fall back (25 October 2026): UTC offset changes between Saturday and Sunday", one,
        now="2026-10-24T13:00:00.000Z", chosen="last")
    add("spring forward 2027 (28 March)", one, now="2027-03-27T17:00:00.000Z")
    add("preparation delay counted in elapsed time across the fall back", one, now="2026-10-24T21:30:00.000Z",
        cfg=settings(minPrepMinutes=600, maxDaysAhead=1))
    night = {str(d): ["00:00", "04:00"] for d in range(7)}
    add("Paris night slots start on the previous UTC day (summer)", one, now="2026-07-15T12:00:00.000Z",
        cfg=settings(openingHours=night))
    add("today is the Paris date, not the UTC date", one, now="2026-12-23T23:30:00.000Z",
        cfg=settings(maxDaysAhead=0))
    late = {str(d): ["22:00", "24:00"] for d in range(7)}
    add("closing at 24:00, last slot ends at Paris midnight", one, now="2026-12-24T12:00:00.000Z",
        cfg=settings(openingHours=late, maxDaysAhead=0), chosen="last")
    add("no opening hours: no slot", one, cfg=settings(openingHours={}),
        chosen=slot("2026-12-24T11:00:00.000Z", "2026-12-24T12:00:00.000Z"))

    # daylight saving inside the opening hours (night hours, so the change is within the day)
    def night_of(opening: str, closing: str) -> dict:
        return settings(openingHours={"6": [opening, closing]}, minPrepMinutes=0, maxDaysAhead=0)

    spring, fall = "2026-03-28T23:00:00.000Z", "2026-10-24T22:00:00.000Z"
    add("spring night: the skipped hour gives no duplicate slot", one, now=spring,
        cfg=night_of("00:00", "05:00"), chosen="last")
    add("fall night: first 02:00 (summer time) is bookable", one, now=fall, cfg=night_of("00:00", "05:00"),
        chosen=slot("2026-10-25T00:00:00.000Z", "2026-10-25T01:00:00.000Z"))
    add("fall night: second 02:00 (winter time) is bookable", one, now=fall, cfg=night_of("00:00", "05:00"),
        chosen=slot("2026-10-25T01:00:00.000Z", "2026-10-25T02:00:00.000Z"))
    add("opening at a skipped time maps forward", one, now=spring, cfg=night_of("02:30", "05:00"))
    add("closing at a skipped time maps forward", one, now=spring, cfg=night_of("00:00", "02:30"), chosen="last")
    add("opening at a repeated time uses its first occurrence", one, now=fall, cfg=night_of("02:30", "05:00"))
    add("closing at a repeated time uses its last occurrence", one, now=fall, cfg=night_of("00:00", "02:30"),
        chosen="last")

    rng = random.Random(seed)
    sellable = ["jam", "honey", "lentils", "oats", "low", "odd", "half"]
    units = {p["id"]: p["unit"] for p in PRODUCTS}
    for n in range(RANDOM_CASES):
        lines = [weight(i, rng.randrange(100, 3001)) if units[i] == "kg" else unit(i, rng.randrange(1, 7))
                 for i in rng.sample(sellable, rng.randrange(2, 6))]
        now = f"2026-{rng.randrange(1, 13):02d}-{rng.randrange(1, 28):02d}T{rng.randrange(5, 18):02d}:{rng.randrange(60):02d}:00.000Z"
        cfg = settings(slotMinutes=rng.choice([15, 30, 60]), minPrepMinutes=rng.choice([0, 60, 120]), maxDaysAhead=2)
        listed = available_slots(cfg, now)
        add(f"random cart {n + 1} (seed {seed})", lines, now=now, cfg=cfg, chosen=listed[rng.randrange(len(listed))])
    return {"cases": cases}


def dumps(d: dict) -> str:
    """One case per line. Deterministic."""
    body = ",\n".join(json.dumps(c, ensure_ascii=False, separators=(",", ":")) for c in d["cases"])
    return f'{{"cases":[\n{body}\n]}}\n'


def write(path: Path = PATH, seed: int = SEED) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(dumps(build(seed)), encoding="utf-8", newline="\n")
    return path


if __name__ == "__main__":
    print(write(), len(build()["cases"]), "cases")
