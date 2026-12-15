"""One replayable business day for one device: `uv run python -m kilo_analytics.sales_day`.

Writes fixtures/sales_day.json. Synthetic and seeded: not real-world evidence. Assumptions are
documented in analytics/README.md ("Sales day").
"""

from __future__ import annotations

import json
import math
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from .ticket import allocate, compute_ticket, price_ticket, refund_ticket, sold_quantity, z_report

FIXTURES = Path(__file__).resolve().parents[2] / "fixtures"
SEED = 20261217
PARIS = ZoneInfo("Europe/Paris")
DAY = (2026, 11, 17)  # a Tuesday, CET (UTC+1)
N_TICKETS = 276
OPENING_FLOAT = 150_000_000
MIN_GAP_S = 12

# id, name, category, saleUnit, price TTC micros (per unit or per kg), vatBps, popularity, modes, extra
PRODUCTS = [
    ("lentilles-vertes", "Lentilles vertes (vrac)", "c-bulk", "kg", 4_890_000, 550, 9, ["weight"]),
    ("riz-basmati", "Riz basmati (vrac)", "c-bulk", "kg", 3_950_000, 550, 8, ["weight"]),
    ("pates-fusilli", "Fusilli (vrac)", "c-bulk", "kg", 3_200_000, 550, 7, ["weight"]),
    ("farine-t65", "Farine T65 (vrac)", "c-bulk", "kg", 1_850_000, 550, 5, ["weight"]),
    ("amandes", "Amandes (vrac)", "c-bulk", "kg", 16_900_000, 550, 4, ["weight"]),
    ("flocons-avoine", "Flocons d'avoine (vrac)", "c-bulk", "kg", 3_450_000, 550, 5, ["weight"]),
    ("noix-de-cajou", "Noix de cajou (vrac)", "c-bulk", "kg", 19_800_000, 550, 3, ["weight"]),
    ("tomates", "Tomates", "c-produce", "kg", 3_950_000, 550, 10, ["weight"]),
    ("pommes", "Pommes", "c-produce", "kg", 3_490_000, 550, 9, ["weight"]),
    ("carottes", "Carottes", "c-produce", "kg", 1_890_000, 550, 8, ["weight"]),
    ("pommes-de-terre", "Pommes de terre", "c-produce", "kg", 1_590_000, 550, 8, ["weight"]),
    ("courgettes", "Courgettes", "c-produce", "kg", 3_290_000, 550, 5, ["weight"]),
    ("bananes", "Bananes", "c-produce", "kg", 2_290_000, 550, 6, ["weight"]),
    ("fromage-comte", "Comte (etiquette poids)", "c-cheese", "kg", 24_900_000, 550, 5, ["label_weight"]),
    ("olives", "Olives (etiquette poids)", "c-cheese", "kg", 14_500_000, 550, 3, ["label_weight"]),
    ("salade", "Salade", "c-produce", "unit", 1_490_000, 550, 7, ["unit"]),
    ("potiron-piece", "Potiron (au quart, demi, entier)", "c-produce", "unit", 3_350_000, 550, 2, ["unit_frac"]),
    ("miel-pot", "Miel pot 250 g", "c-other", "unit", 7_800_000, 550, 3, ["unit"]),
    ("soupe-du-jour", "Soupe du jour", "c-other", "unit", 3_200_000, 1000, 4, ["unit"]),
    ("sac-reutilisable", "Sac reutilisable", "c-other", "unit", 1_500_000, 2000, 3, ["unit"]),
    ("savon", "Savon en pain", "c-other", "unit", 4_500_000, 2000, 2, ["unit"]),
    ("cidre", "Cidre brut 75 cl", "c-other", "unit", 3_900_000, 2000, 3, ["unit"]),
    ("barquette-fraises", "Barquette de fruits (etiquette prix)", "c-produce", "unit", 0, 550, 5, ["label_price"]),
    ("plateau-fromages", "Plateau fromages (etiquette prix)", "c-cheese", "unit", 0, 550, 3, ["label_price"]),
]
CATEGORIES = [("c-bulk", "Vrac", 550), ("c-produce", "Fruits et legumes", 550),
              ("c-cheese", "Cremerie", 550), ("c-other", "Divers", 2000)]
BULK_TARES = [85, 120, 140, 210, 320]
BIN_PRODUCT = "lentilles-vertes"
SHORTFALL_PRODUCT = "noix-de-cajou"
TOMATO_CHANGE_LOCAL = "14:00:00"


def _utc(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _local(sec: int) -> datetime:
    return datetime(*DAY, tzinfo=PARIS) + timedelta(seconds=sec)


def _hms(sec: int) -> int:
    return sec  # clarity alias


def _snapshots() -> dict[str, list[dict]]:
    snaps: dict[str, list[dict]] = {}
    change = _utc(datetime(*DAY, 14, 0, 0, tzinfo=PARIS))
    start = _utc(datetime(*DAY, 0, 0, 0, tzinfo=PARIS))
    for pid, _n, _c, _u, price, vat, _p, modes in PRODUCTS:
        if "label_price" in modes:
            continue
        snaps[pid] = [{"id": f"snap-{pid}-1", "effectiveFrom": start, "priceMicros": price, "vatBps": vat,
                       "origin": "manual"}]
    snaps["tomates"].append({"id": "snap-tomates-2", "effectiveFrom": change, "priceMicros": 4_490_000,
                             "vatBps": 550, "origin": "manual"})
    return snaps


def _price_at(snaps: list[dict], at_utc: str) -> dict:
    cur = snaps[0]
    for s in snaps:
        if s["effectiveFrom"] <= at_utc:
            cur = s
    return cur


def _times(rng: random.Random) -> list[int]:
    weights = {8: 3, 9: 5, 10: 8, 11: 9, 12: 6, 13: 3, 14: 3, 15: 5, 16: 8, 17: 10, 18: 9, 19: 2}
    hours = list(weights)
    out = []
    for _ in range(N_TICKETS):
        h = rng.choices(hours, [weights[x] for x in hours])[0]
        lo = 30 * 60 if h == 8 else 0
        hi = 3600 if h < 19 else 1800
        out.append(h * 3600 + rng.randrange(lo, hi))
    out.sort()
    for i in range(1, len(out)):
        out[i] = max(out[i], out[i - 1] + MIN_GAP_S)
    return out


def _gen_lines(rng: random.Random, at_utc: str, snaps: dict, by_id: dict, special: str | None) -> tuple[list[dict], list[dict]]:
    """Returns (lines, consumptions)."""
    pop_cache = {k: [p for p in PRODUCTS if k in p[7]] for k in
                 ("weight", "unit", "unit_frac", "label_weight", "label_price")}

    def pick(kind):
        pool = pop_cache[kind]
        return rng.choices(pool, [p[6] for p in pool])[0]

    if special == "tare_eq_gross":
        p = pick("weight")
        s = _price_at(snaps[p[0]], at_utc)
        t = rng.choice(BULK_TARES)
        return [{"kind": "weight", "productId": p[0], "grossGrams": t, "tareGrams": t,
                 "pricePerKgMicros": s["priceMicros"], "vatBps": s["vatBps"], "snapshotId": s["id"]}], \
               [{"productId": p[0], "quantity": 0, "lineIndex": 0}]
    n = 1 + min(5, int(rng.expovariate(0.55)))
    lines, cons = [], []
    for _ in range(n):
        r = rng.random()
        if r < 0.42:
            kind = "weight"
        elif r < 0.62:
            kind = "unit"
        elif r < 0.70:
            kind = "free"
        elif r < 0.80:
            kind = "label_price"
        elif r < 0.92:
            kind = "label_weight"
        else:
            kind = "unit_frac"
        if kind == "free":
            cat = rng.choice(CATEGORIES)
            amount = rng.randrange(10, 300) * 50_000  # 0.50 .. 15.00 in 5 cent steps
            lines.append({"kind": "free", "categoryId": cat[0], "amountMicros": amount, "vatBps": cat[2]})
            continue
        p = pick(kind if kind != "unit_frac" else "unit_frac")
        pid = p[0]
        if kind in ("weight", "label_weight"):
            s = _price_at(snaps[pid], at_utc)
            net = int(min(4000, max(20, rng.lognormvariate(math.log(450 if kind == "weight" else 380), 0.6))))
            net = (net // 5) * 5 or 5
            if kind == "weight":
                if p[2] == "c-bulk":
                    tare = rng.choice(BULK_TARES) if rng.random() < 0.85 else rng.randrange(20, 90)
                else:
                    tare = 0 if rng.random() < 0.8 else 12
                lines.append({"kind": "weight", "productId": pid, "grossGrams": net + tare, "tareGrams": tare,
                              "pricePerKgMicros": s["priceMicros"], "vatBps": s["vatBps"], "snapshotId": s["id"]})
                cons.append({"productId": pid, "quantity": net, "lineIndex": len(lines) - 1})
            else:
                lines.append({"kind": "label_weight", "productId": pid, "grams": net,
                              "pricePerKgMicros": s["priceMicros"], "vatBps": s["vatBps"], "snapshotId": s["id"]})
                cons.append({"productId": pid, "quantity": net, "lineIndex": len(lines) - 1})
        elif kind == "label_price":
            amount = rng.randrange(180, 1300) * 10_000  # 1.80 .. 12.99
            lines.append({"kind": "label_price", "productId": pid, "amountMicros": amount, "vatBps": p[5]})
            cons.append({"productId": pid, "quantity": 1000, "lineIndex": len(lines) - 1})
        else:
            s = _price_at(snaps[pid], at_utc)
            q = rng.choice([500, 1000, 1500]) if kind == "unit_frac" else 1000 * rng.choice([1, 1, 1, 2, 2, 3, 4, 6])
            lines.append({"kind": "unit", "productId": pid, "quantityMilli": q, "unitPriceMicros": s["priceMicros"],
                          "vatBps": s["vatBps"], "snapshotId": s["id"]})
            cons.append({"productId": pid, "quantity": q, "lineIndex": len(lines) - 1})
    return lines, cons


def _payments(rng: random.Random, total: int) -> list[dict]:
    if total == 0:
        return []
    r = rng.random()
    notes = [5_000_000, 10_000_000, 20_000_000, 50_000_000]
    if r < 0.48:
        return [{"method": "card", "amountMicros": total}]
    if r < 0.78:
        mode = rng.random()
        if mode < 0.30:
            tender = total
        elif mode < 0.50:
            tender = -(-total // 1_000_000) * 1_000_000  # next whole euro
            tender = tender if tender >= total else total
        else:
            tender = rng.choice([n for n in notes if n >= total] or [-(-total // 10_000_000) * 10_000_000])
        return [{"method": "cash", "amountMicros": tender}]
    if r < 0.88 and total > 4_000_000:
        part = rng.choice([2, 5, 10, 15, 20]) * 1_000_000
        part = min(part, (total // 1_000_000 - 1) * 1_000_000) or 1_000_000
        rest = total - part
        if rng.random() < 0.3:  # cash tendered above its share: change
            return [{"method": "card", "amountMicros": rest}, {"method": "cash", "amountMicros": part + 5_000_000}]
        return [{"method": "cash", "amountMicros": part}, {"method": "card", "amountMicros": rest}]
    if r < 0.94 and total >= 15_000_000:
        return [{"method": "cheque", "amountMicros": total}]
    if total > 6_000_000:
        part = 5_000_000
        return [{"method": "cheque", "amountMicros": total - part}, {"method": "cash", "amountMicros": part}]
    return [{"method": "card", "amountMicros": total}]


def _round_up(n: int, step: int) -> int:
    return -(-n // step) * step


def build() -> dict:
    rng = random.Random(SEED)
    snaps = _snapshots()
    by_id = {p[0]: p for p in PRODUCTS}
    times = _times(rng)
    special_at = {}
    idx = rng.sample(range(10, N_TICKETS - 10), 6)
    special_at[idx[0]] = "tare_eq_gross"
    special_at[idx[1]] = "full_discount"
    special_at[idx[2]] = "full_discount"
    held_idx = set(rng.sample(range(5, N_TICKETS - 5), 7))
    fill2_local = 14 * 3600 + 10 * 60

    tickets = []
    consumptions = []  # in ticket order
    for i, sec in enumerate(times):
        at = _utc(_local(sec))
        sp = special_at.get(i)
        lines, cons = _gen_lines(rng, at, snaps, by_id, sp)
        # cancellation
        cancelled = []
        if sp is None and len(lines) >= 2 and rng.random() < 0.08:
            cancelled = [rng.randrange(len(lines))]
        # line discount
        if sp is None and rng.random() < 0.05:
            j = rng.randrange(len(lines))
            lines[j]["discount"] = ({"type": "percent", "bps": rng.choice([500, 1000, 1500, 2000])}
                                    if rng.random() < 0.7 else {"type": "amount", "amountMicros": 50_000 * rng.randrange(1, 6)})
        t = {"lines": lines, "cancelledLineIndexes": cancelled, "discount": None}
        # a line amount discount must not exceed its line: fall back to percent when it would
        try:
            price_ticket(t)
        except Exception:
            for ln in lines:
                if ln.get("discount", {}).get("type") == "amount":
                    ln["discount"] = {"type": "percent", "bps": 1000}
        if sp == "full_discount":
            t["discount"] = {"type": "percent", "bps": 10_000}
        elif sp is None and rng.random() < 0.07:
            t["discount"] = ({"type": "percent", "bps": rng.choice([500, 1000, 1500])} if rng.random() < 0.6
                             else {"type": "amount", "amountMicros": 100_000 * rng.randrange(5, 30)})
            try:
                price_ticket(t)
            except Exception:
                t["discount"] = {"type": "percent", "bps": 500}
        priced = price_ticket(t)
        t["payments"] = _payments(rng, priced["totalMicros"])
        t["number"] = i + 1
        t["id"] = f"t-{i + 1:04d}"
        t["validatedAt"] = at
        t["localTime"] = _local(sec).strftime("%H:%M:%S")
        held = None
        if i in held_idx:
            held_s = sec - rng.randrange(180, 1200)
            held = {"heldAt": _utc(_local(held_s)), "resumedAt": _utc(_local(sec - rng.randrange(5, 40)))}
        t["held"] = held
        t["expected"] = compute_ticket(t, with_paid=True)
        assert t["expected"]["error"] is None, (t["id"], t["expected"]["error"])
        t["modes"] = sorted({ln["kind"] for i2, ln in enumerate(lines) if i2 not in cancelled})
        for c in cons:
            if c["lineIndex"] in cancelled or c["quantity"] == 0:
                continue
            consumptions.append({"at": at, "ticket": i + 1, **c})
        tickets.append(t)

    # ---- lots from the consumption of the day
    totals: dict[str, int] = {}
    pre_fill2: dict[str, int] = {}
    fill2_utc = _utc(_local(fill2_local))
    for c in consumptions:
        totals[c["productId"]] = totals.get(c["productId"], 0) + c["quantity"]
        if c["at"] < fill2_utc:
            pre_fill2[c["productId"]] = pre_fill2.get(c["productId"], 0) + c["quantity"]
    lots, bins = [], []
    for p in PRODUCTS:
        pid, unit = p[0], p[3]
        C = totals.get(pid, 0)
        step = 500 if unit == "kg" else 1000
        dry = p[2] in ("c-bulk",)
        if pid == BIN_PRODUCT:
            c1 = pre_fill2.get(pid, 0)
            c2 = C - c1
            lots += [
                {"id": "L-lent-A", "productId": pid, "expiryKind": "DDM", "expiry": "2027-05-10", "receivedAt": "2026-11-12T09:00:00Z",
                 "openingQty": _round_up(int(c1 * 1.2) + 500, 500)},
                {"id": "L-lent-B", "productId": pid, "expiryKind": "DDM", "expiry": "2027-06-20", "receivedAt": "2026-11-16T09:00:00Z",
                 "openingQty": _round_up(int(c2 * 1.2) + 2000, 500)},
                {"id": "L-lent-C", "productId": pid, "expiryKind": "DDM", "expiry": "2027-03-01", "receivedAt": "2026-10-20T09:00:00Z",
                 "openingQty": 10_000},
            ]
            bins.append({"id": "bin-lentilles", "productId": pid, "fills": [
                {"at": _utc(datetime(*DAY, 7, 45, 0, tzinfo=PARIS)), "lotId": "L-lent-A", "quantity": 15_000},
                {"at": fill2_utc, "lotId": "L-lent-B", "quantity": 15_000}]})
            continue
        if C == 0:
            C = 3 * step
        total = _round_up(int(C * 1.35), step)
        if pid == SHORTFALL_PRODUCT:
            total = (int(C * 0.9) // step) * step
        f1 = rng.uniform(0.25, 0.38)
        f2 = rng.uniform(0.3, 0.4)
        q1 = max(step, _round_up(int(total * f1), step))
        q2 = max(step, _round_up(int(total * f2), step))
        q3 = max(step, total - q1 - q2)
        base = datetime(*DAY).date()
        if dry:
            exp = [f"2027-0{rng.randrange(3, 9)}-{rng.randrange(10, 28)}" for _ in range(3)]
            kind = "DDM"
        else:
            kind = "DLC" if pid not in ("savon", "sac-reutilisable", "cidre", "miel-pot") else "DDM"
            if kind == "DLC":
                exp = [(base + timedelta(days=d)).isoformat() for d in (rng.randrange(1, 3), rng.randrange(3, 5), rng.randrange(5, 8))]
            else:
                exp = [f"2027-0{rng.randrange(3, 9)}-{rng.randrange(10, 28)}" for _ in range(3)]
        exp.sort()
        recv = [f"2026-11-{10 + k:02d}T08:00:00Z" for k in range(3)]
        if pid == "riz-basmati":
            exp[1] = exp[0]  # same expiry: the lot received first is drawn first (here lot 2)
            recv[0], recv[1] = recv[1], recv[0]
        for k, (q, e) in enumerate(zip((q1, q2, q3), exp)):
            lots.append({"id": f"L-{pid}-{k + 1}", "productId": pid, "expiryKind": kind, "expiry": e,
                         "receivedAt": recv[k], "openingQty": q})

    allocs, remaining = allocate(lots, bins, consumptions)
    by_ticket: dict[int, list[dict]] = {}
    for c, rows in zip(consumptions, allocs):
        for r in rows:
            by_ticket.setdefault(c["ticket"], []).append({"lineIndex": c["lineIndex"], **r})
    for t in tickets:
        t["expected"]["allocations"] = by_ticket.get(t["number"], [])

    # ---- refunds of earlier tickets
    refunds = _refunds(rng, tickets)

    zt = [{"payments": t["payments"], "cancelledLineIndexes": t["cancelledLineIndexes"], "expected": t["expected"]} for t in tickets]
    z = z_report(OPENING_FLOAT, zt, refunds)
    z["countedCashMicros"] = z["cashExpectedMicros"]
    z["cashGapMicros"] = 0

    products = []
    for p in PRODUCTS:
        pid, name, cat, unit, price, vat, _pop, modes = p
        products.append({"id": pid, "name": name, "categoryId": cat, "saleUnit": unit, "vatBps": vat,
                         "stockUnit": "g" if unit == "kg" else "milli",
                         "salesModes": [m.replace("unit_frac", "unit") for m in modes],
                         "priceSnapshots": snaps.get(pid, [])})
    stats_modes: dict[str, int] = {}
    for t in tickets:
        for m in t["modes"]:
            stats_modes[m] = stats_modes.get(m, 0) + 1
    return {
        "version": 1,
        "seed": SEED,
        "note": "Synthetic business day, one device. Not real-world evidence.",
        "businessDate": "2026-11-17",
        "timezone": "Europe/Paris",
        "deviceId": "pos-1",
        "openingFloatMicros": OPENING_FLOAT,
        "catalogue": {"categories": [{"id": c[0], "name": c[1], "vatBps": c[2]} for c in CATEGORIES],
                      "products": products, "lots": lots, "bins": bins},
        "tickets": tickets,
        "refunds": refunds,
        "expectedZ": z,
        "expectedStockAfter": {l["id"]: remaining[l["id"]] for l in lots},
        "stats": {"tickets": len(tickets), "refunds": len(refunds), "ticketsPerMode": stats_modes,
                  "heldTickets": sum(1 for t in tickets if t["held"])},
    }


def _refunds(rng: random.Random, tickets: list[dict]) -> list[dict]:
    def active(t):
        c = set(t["cancelledLineIndexes"])
        return [i for i, n in enumerate(t["expected"]["paidLineTotalsMicros"]) if i not in c and n > 0]

    def methods(t):
        return {p["method"] for p in t["payments"]}

    def full(t, idx):
        return [{"lineIndex": i, "quantity": sold_quantity(t["lines"][i])} for i in idx]

    early = [t for t in tickets if t["validatedAt"] < tickets[int(len(tickets) * 0.7)]["validatedAt"] and active(t)]
    used: set[int] = set()

    def pickt(pred, k):
        pool = [t for t in early if pred(t) and t["number"] not in used]
        out = rng.sample(pool, k)
        used.update(t["number"] for t in out)
        return out

    plan = []  # (ticket, request, method)
    for t in pickt(lambda t: "cash" in methods(t) and len(active(t)) == 1 and not t["discount"], 3):
        plan.append((t, full(t, active(t)), "cash"))
    for t in pickt(lambda t: methods(t) == {"card"} and len(active(t)) == 1, 2):
        plan.append((t, full(t, active(t)), "card"))
    # two refunds on one multi-line ticket: the first line, then the rest
    t = pickt(lambda t: methods(t) == {"card"} and len(active(t)) >= 3, 1)[0]
    a = active(t)
    plan.append((t, full(t, a[:1]), "card"))
    plan.append((t, full(t, a[1:]), "card"))
    # a partial quantity, then the remaining quantity of a unit line
    t = pickt(lambda t: methods(t) == {"card"} and any(
        ln["kind"] == "unit" and ln["quantityMilli"] >= 2000 and i in active(t) for i, ln in enumerate(t["lines"])), 1)[0]
    i = next(i for i, ln in enumerate(t["lines"]) if ln["kind"] == "unit" and ln["quantityMilli"] >= 2000 and i in active(t))
    q = t["lines"][i]["quantityMilli"]
    plan.append((t, [{"lineIndex": i, "quantity": 1000}], "card"))
    plan.append((t, [{"lineIndex": i, "quantity": q - 1000}], "card"))
    # a full refund of a ticket with a ticket-level discount
    t = pickt(lambda t: t["discount"] is not None and len(active(t)) >= 2 and "cash" in methods(t), 1)[0]
    plan.append((t, full(t, active(t)), "cash"))
    # a refund on a ticket with a line-level discount
    cand = [x for x in early if x["number"] not in used and any("discount" in ln for ln in x["lines"]) and active(x)]
    if cand:
        t = cand[0]
        used.add(t["number"])
        plan.append((t, full(t, active(t)), "card" if "cash" not in methods(t) else "cash"))
    out = []
    earlier: dict[int, list[dict]] = {}
    for t, request, method in plan:
        res = refund_ticket(t, t["expected"]["paidLineTotalsMicros"], earlier.get(t["number"], []), request)
        earlier.setdefault(t["number"], []).append(res)
        out.append({"ticketNumber": t["number"], "lines": res["lines"], "method": method,
                    "amountMicros": res["amountMicros"], "vat": res["vat"], "_after": t["validatedAt"]})
    # times: after the original ticket (and after any earlier refund of it), before closing
    last_for: dict[int, str] = {}
    for r in out:
        base = datetime.strptime(max(r["_after"], last_for.get(r["ticketNumber"], "")), "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
        at = base + timedelta(minutes=rng.randrange(20, 120), seconds=rng.randrange(0, 60))
        limit = _local(19 * 3600 + 25 * 60).astimezone(timezone.utc)
        at = min(at, limit)
        r["at"] = at.strftime("%Y-%m-%dT%H:%M:%SZ")
        last_for[r["ticketNumber"]] = r["at"]
        del r["_after"]
    out.sort(key=lambda r: (r["at"], r["ticketNumber"]))
    for k, r in enumerate(out):
        r["id"] = f"r-{k + 1:03d}"
        r["number"] = k + 1
    return [{"id": r["id"], "number": r["number"], "at": r["at"], **{k: v for k, v in r.items() if k not in ("id", "number", "at")}}
            for r in out]


def write(path: Path | None = None) -> Path:
    path = path or FIXTURES / "sales_day.json"
    d = build()
    head = {k: d[k] for k in ("version", "seed", "note", "businessDate", "timezone", "deviceId", "openingFloatMicros")}
    parts = ["{"]
    for k, v in head.items():
        parts.append(f"{json.dumps(k)}: {json.dumps(v, ensure_ascii=False)},")
    cat = d["catalogue"]
    parts.append('"catalogue": {')
    parts.append(f'"categories": {json.dumps(cat["categories"], ensure_ascii=False)},')
    parts.append('"products": [')
    parts.append(",\n".join(json.dumps(p, separators=(",", ":"), ensure_ascii=False) for p in cat["products"]))
    parts.append('],')
    parts.append('"lots": [')
    parts.append(",\n".join(json.dumps(p, separators=(",", ":")) for p in cat["lots"]))
    parts.append('],')
    parts.append(f'"bins": {json.dumps(cat["bins"], separators=(",", ":"))}')
    parts.append('},')
    parts.append('"tickets": [')
    parts.append(",\n".join(json.dumps(t, separators=(",", ":"), ensure_ascii=False) for t in d["tickets"]))
    parts.append('],')
    parts.append('"refunds": [')
    parts.append(",\n".join(json.dumps(r, separators=(",", ":")) for r in d["refunds"]))
    parts.append('],')
    parts.append(f'"expectedZ": {json.dumps(d["expectedZ"], indent=1)},')
    parts.append(f'"expectedStockAfter": {json.dumps(d["expectedStockAfter"], indent=1)},')
    parts.append(f'"stats": {json.dumps(d["stats"])}')
    parts.append("}")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(parts) + "\n", encoding="utf-8")
    return path


if __name__ == "__main__":
    p = write()
    d = json.loads(p.read_text())
    print(f"wrote {p}: {d['stats']}")
