"""Seeded synthetic data: supplier parcels and a store year (bulk store or greengrocer).

EVERYTHING HERE IS SYNTHETIC. The code-type mix, demand sizes, shelf lives and
supplier behaviour are documented assumptions (see analytics/README.md), not
measurements. Do not quote results as real-world evidence.

CLI:
  python -m kilo_analytics.synthetic parcels --out fixtures/parcels_sample.json
  python -m kilo_analytics.synthetic store-year --kind bulk --out out/store_year_bulk.jsonl.gz
  python -m kilo_analytics.synthetic store-month --kind bulk --out fixtures/store_month_bulk.json
  python -m kilo_analytics.synthetic fixtures      # regenerate the committed fixtures
"""

from __future__ import annotations

import argparse
import gzip
import io
import json
import math
import random
from datetime import date, timedelta
from pathlib import Path

from . import gs1

DEFAULT_SEED = 42
REFERENCE_DATE = date(2026, 3, 2)  # "today" for parcel expiry dates
STORE_START = date(2026, 1, 1)

SUPPLIERS = [
    {"id": "S1", "name": "Grains du Midi", "style": "GS1"},
    {"id": "S2", "name": "Biocoop Logistique Sud", "style": "SUP-{p}-{n:06d}"},
    {"id": "S3", "name": "Les Vergers de Provence", "style": "VP{n:08d}"},
    {"id": "S4", "name": "Moulin Saint-Martin", "style": "MSM/{p}/{n:05d}"},
    {"id": "S5", "name": "Fruits et Primeurs Rungis", "style": "RGS-{n:07d}"},
    {"id": "S6", "name": "Épices et Fruits Secs du Nord", "style": "EFN{p}{n:06d}"},
]

# (name, category, kind, supplier ids)
PARCEL_PRODUCTS = [
    ("Lentilles vertes 500 g", "legumineuses", "packaged", ["S1", "S2"]),
    ("Pois chiches 500 g", "legumineuses", "packaged", ["S1", "S2"]),
    ("Riz basmati 1 kg", "cereales", "packaged", ["S1", "S6"]),
    ("Flocons d'avoine 500 g", "cereales", "packaged", ["S1", "S4"]),
    ("Farine de blé T65 1 kg", "farines", "packaged", ["S4"]),
    ("Noix de cajou 250 g", "fruits_secs", "packaged", ["S6", "S2"]),
    ("Lentilles corail sac 25 kg", "legumineuses", "bulk", ["S1"]),
    ("Riz complet sac 25 kg", "cereales", "bulk", ["S1", "S2"]),
    ("Flocons d'avoine sac 25 kg", "cereales", "bulk", ["S4"]),
    ("Farine de sarrasin sac 10 kg", "farines", "bulk", ["S4"]),
    ("Noix de cajou vrac 10 kg", "fruits_secs", "bulk", ["S6"]),
    ("Tomates grappe cagette", "legumes", "produce", ["S3", "S5"]),
    ("Courgettes cagette", "legumes", "produce", ["S3", "S5"]),
    ("Pommes Gala cagette", "fruits", "produce", ["S3", "S5"]),
    ("Clémentines Corse cagette", "fruits", "produce", ["S3", "S5"]),
    ("Carottes cagette", "legumes", "produce", ["S5"]),
    ("Poires Conférence cagette", "fruits", "produce", ["S3"]),
]

# Documented assumption, NOT evidence.
CODE_MIX = [("gs1_128", 0.35), ("ean13", 0.25), ("gs1_datamatrix", 0.15), ("proprietary", 0.15), ("unreadable", 0.10)]


def _alloc_counts(n: int) -> list[str]:
    """Deterministic largest-remainder allocation of code types to n items."""
    raw = [(t, p * n) for t, p in CODE_MIX]
    counts = {t: int(x) for t, x in raw}
    rest = n - sum(counts.values())
    for t, x in sorted(raw, key=lambda tx: (-(tx[1] - int(tx[1])), tx[0]))[:rest]:
        counts[t] += 1
    out: list[str] = []
    for t, _ in CODE_MIX:
        out += [t] * counts[t]
    return out


def _gtin13_for(idx: int, supplier: str, rng_seed_salt: int) -> str:
    r = random.Random(f"gtin-{idx}-{supplier}-{rng_seed_salt}")
    body = "376" + "".join(str(r.randrange(10)) for _ in range(9))
    return gs1.with_check_digit(body)


def parcels(seed: int = DEFAULT_SEED, n: int = 120) -> list[dict]:
    """n synthetic supplier parcels with raw scan codes and the expected decode."""
    rng = random.Random(f"parcels-{seed}")
    types = _alloc_counts(n)
    rng.shuffle(types)
    sup_by_id = {s["id"]: s for s in SUPPLIERS}
    gtins: dict[tuple[int, str], str] = {}
    items = []
    for i, code_type in enumerate(types):
        pidx = rng.randrange(len(PARCEL_PRODUCTS))
        name, category, kind, sups = PARCEL_PRODUCTS[pidx]
        sup = rng.choice(sups)
        gtin13 = gtins.setdefault((pidx, sup), _gtin13_for(pidx, sup, seed))
        shelf = rng.randint(3, 10) if kind == "produce" else rng.randint(120, 540)
        expiry = REFERENCE_DATE + timedelta(days=shelf)
        lot = f"{sup}{expiry:%y%j}{rng.randrange(100):02d}"
        weight_g = None
        if kind == "bulk":
            weight_g = rng.choice([10000, 25000])
        elif kind == "produce":
            weight_g = rng.randrange(5000, 12001, 50)
        expected = {"gtin": None, "lot": None, "expiry": None, "expiry_kind": None, "net_weight_g": None}
        raw = ""
        if code_type in ("gs1_128", "gs1_datamatrix"):
            use_15 = code_type == "gs1_datamatrix" and kind != "produce" and rng.random() < 0.5
            date_ai = "15" if use_15 else "17"
            els = [("01", gs1.gtin14(gtin13))]
            weight_el = [("3103", f"{weight_g:06d}")] if weight_g else []
            if code_type == "gs1_128":
                els += weight_el + [(date_ai, gs1.format_date(expiry.isoformat())), ("10", lot)]
                prefix = "]C1" if rng.random() < 0.5 else ""
            else:  # lot in the middle so that a GS separator is exercised
                els += [("10", lot), (date_ai, gs1.format_date(expiry.isoformat()))] + weight_el
                prefix = "]d2"
            raw = gs1.encode(els, prefix)
            expected = {
                "gtin": gs1.gtin14(gtin13), "lot": lot, "expiry": expiry.isoformat(),
                "expiry_kind": "DDM" if date_ai == "15" else "DLC", "net_weight_g": weight_g,
            }
        elif code_type == "ean13":
            raw = gtin13
            expected["gtin"] = gs1.gtin14(gtin13)
        elif code_type == "proprietary":
            style = sup_by_id[sup]["style"]
            if style == "GS1":  # supplier S1 sometimes uses an internal pallet code
                style = "GDM-{p}-{n:06d}"
            raw = style.format(p=category[:3].upper(), n=rng.randrange(1, 10**6))
        items.append({
            "id": f"parcel-{i:04d}", "supplier": sup, "product": name, "category": category,
            "kind": kind, "code_type": code_type, "raw_code": raw, "expected": expected,
        })
    return items


# ---------------------------------------------------------------- store year

# bulk: (name, supplier, shelf_days range, pack_g, bin_capacity_g, line mean grams)
BULK_PRODUCTS = [
    ("Lentilles vertes", "S1"), ("Lentilles corail", "S1"), ("Lentilles blondes", "S1"), ("Pois chiches", "S1"),
    ("Haricots blancs", "S1"), ("Riz basmati", "S1"), ("Riz complet", "S2"), ("Riz rond", "S2"),
    ("Quinoa", "S2"), ("Boulgour", "S2"), ("Flocons d'avoine", "S4"), ("Muesli croustillant", "S4"),
    ("Farine de blé T65", "S4"), ("Farine de sarrasin", "S4"), ("Farine de pois chiche", "S4"),
    ("Semoule fine", "S4"), ("Noix de cajou", "S6"), ("Amandes", "S6"), ("Noisettes", "S6"),
    ("Raisins secs", "S6"), ("Abricots secs", "S6"), ("Dattes Deglet", "S6"), ("Graines de tournesol", "S6"),
    ("Graines de courge", "S6"), ("Sucre complet", "S2"), ("Pâtes coquillettes", "S2"),
    ("Pâtes penne", "S2"), ("Épeautre", "S1"),
]
# produce: (name, supplier, unit)
PRODUCE_PRODUCTS = [
    ("Tomates", "S3", "g"), ("Courgettes", "S3", "g"), ("Pommes Gala", "S5", "g"), ("Clémentines", "S5", "g"),
    ("Carottes", "S5", "g"), ("Pommes de terre", "S5", "g"), ("Oignons jaunes", "S5", "g"),
    ("Poires Conférence", "S3", "g"), ("Bananes", "S5", "g"), ("Poireaux", "S3", "g"),
    ("Aubergines", "S3", "g"), ("Poivrons", "S3", "g"), ("Concombres", "S3", "unit"),
    ("Salade batavia", "S3", "unit"), ("Avocats", "S5", "unit"), ("Citrons", "S5", "unit"),
    ("Champignons de Paris", "S5", "g"), ("Épinards", "S3", "g"), ("Fraises", "S3", "g"),
    ("Kiwis", "S5", "g"), ("Oranges", "S5", "g"), ("Ail", "S5", "g"),
]
WEEKDAY_FACTOR = [0.8, 0.9, 1.0, 1.0, 1.2, 1.5, 0.0]  # Mon..Sun, Sunday closed
TICKETS_PER_DAY = 150.0
LINES_PER_TICKET = 3.0


def _poisson(rng: random.Random, lam: float) -> int:
    limit, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= rng.random()
        if p <= limit:
            return k
        k += 1


def _catalog(kind: str, rng: random.Random) -> list[dict]:
    if kind == "bulk":
        raw = [(n, s, "g") for n, s in BULK_PRODUCTS]
    elif kind == "produce":
        raw = list(PRODUCE_PRODUCTS)
    else:
        raise ValueError("kind must be 'bulk' or 'produce'")
    weights = [1.0 / (r + 1) ** 0.9 for r in range(len(raw))]  # Zipf-like popularity
    order = list(range(len(raw)))
    rng.shuffle(order)
    total = sum(weights)
    cat = []
    for rank, idx in enumerate(order):
        name, sup, unit = raw[idx]
        share = weights[rank] / total
        if kind == "bulk":
            med, pack, shelf = 350.0, rng.choice([10000, 25000]), (150, 400)
        elif unit == "g":
            med, pack, shelf = 800.0, 5000 * rng.choice([1, 2]), (5, 12)
        else:
            med, pack, shelf = 2.0, 10 * rng.choice([1, 2]), (4, 9)
        mean_qty = med * math.exp(0.5 * 0.5 ** 2) if unit == "g" else med
        cat.append({
            "id": f"{'B' if kind == 'bulk' else 'V'}{idx:02d}", "name": name, "supplier": sup, "unit": unit,
            "share": share, "median_qty": med, "pack": pack, "shelf": shelf,
            "daily_demand": TICKETS_PER_DAY * LINES_PER_TICKET * share * mean_qty,
        })
    cat.sort(key=lambda p: p["id"])
    return cat


def _line_qty(p: dict, rng: random.Random) -> int:
    if p["unit"] == "unit":
        return max(1, min(8, 1 + _poisson(rng, p["median_qty"] - 1)))
    q = p["median_qty"] * math.exp(0.5 * rng.gauss(0, 1))
    return int(min(3000, max(50, round(q / 10) * 10)))


class _Store:
    def __init__(self, kind: str, seed: int, days: int):
        self.kind, self.days = kind, days
        self.rng = random.Random(f"store-{kind}-{seed}")
        self.cat = _catalog(kind, self.rng)
        self.bulk = kind == "bulk"
        self.lots: dict[str, list[dict]] = {p["id"]: [] for p in self.cat}  # in stock (backroom / shelf)
        self.bins: dict[str, dict] = {}  # product -> {"bin","lot","qty","expiry"}
        self.lot_seq = 0
        self.ticket = 0
        self.events: list[list] = []

    def meta(self) -> dict:
        return {
            "format": "kilo-synthetic-store-v1", "synthetic": True, "kind": self.kind,
            "start": STORE_START.isoformat(), "days": self.days,
            "columns": {
                "delivery": ["delivery", "date", "supplier", "product", "lot", "qty", "expiry", "expiry_kind"],
                "fill": ["fill", "date", "bin", "product", "lot", "qty_g", "closes_lot"],
                "sale": ["sale", "date", "ticket", "product", "qty", "lot"],
                "waste": ["waste", "date", "product", "lot", "qty", "reason"],
                "stockout": ["stockout", "date", "ticket", "product", "qty_missing"],
            },
            "products": [
                {"id": p["id"], "name": p["name"], "supplier": p["supplier"], "unit": p["unit"],
                 **({"bin": "BIN" + p["id"][1:]} if self.bulk else {})} for p in self.cat
            ],
        }

    def total_stock(self, pid: str) -> int:
        s = sum(l["qty"] for l in self.lots[pid])
        if pid in self.bins:
            s += self.bins[pid]["qty"]
        return s

    def sweep(self, day: date):
        for p in self.cat:
            pid, iso = p["id"], day.isoformat()
            keep = []
            for l in self.lots[pid]:
                if l["expiry"] < iso:
                    if l["qty"] > 0:
                        self.events.append(["waste", iso, pid, l["id"], l["qty"], "expiry"])
                else:
                    keep.append(l)
            self.lots[pid] = keep
            b = self.bins.get(pid)
            if b and b["expiry"] < iso:
                if b["qty"] > 0:
                    self.events.append(["waste", iso, pid, b["lot"], b["qty"], "bin_expiry"])
                del self.bins[pid]

    def deliver(self, day: date, first_day: bool):
        iso = day.isoformat()
        dow = day.weekday()
        days_delivery = (1, 4) if self.bulk else (1, 3, 5)
        if not (first_day or dow in days_delivery):
            return
        reorder, cover = (6.0, 16.0) if self.bulk else (2.5, 4.0)
        for p in self.cat:
            need = cover * p["daily_demand"] - self.total_stock(p["id"])
            if not (first_day or self.total_stock(p["id"]) < reorder * p["daily_demand"]):
                continue
            if not first_day and self.rng.random() < 0.03:
                continue  # supplier shortfall: late delivery, source of stock-outs
            if need <= 0:
                continue
            packs = max(1, math.ceil(need / p["pack"]))
            self.lot_seq += 1
            lot = f"L{self.lot_seq:05d}"
            shelf = self.rng.randint(*p["shelf"])
            expiry = (day + timedelta(days=shelf)).isoformat()
            qty = packs * p["pack"]
            self.lots[p["id"]].append({"id": lot, "qty": qty, "expiry": expiry, "received": iso})
            self.events.append(["delivery", iso, p["supplier"], p["id"], lot, qty, expiry, "DDM" if self.bulk else "DLC"])

    def _refill_bin(self, p: dict, iso: str) -> bool:
        lots = [l for l in self.lots[p["id"]] if l["qty"] > 0]
        if not lots:
            return False
        lot = min(lots, key=lambda l: (l["expiry"], l["received"], l["id"]))
        cap = 15000 if p["pack"] >= 25000 else 8000
        q = min(cap, lot["qty"])
        lot["qty"] -= q
        prev = self.bins.get(p["id"])
        binid = "BIN" + p["id"][1:]
        self.events.append(["fill", iso, binid, p["id"], lot["id"], q, prev["lot"] if prev else None])
        self.bins[p["id"]] = {"lot": lot["id"], "qty": q, "expiry": lot["expiry"]}
        return True

    def sell(self, iso: str, tk: int, p: dict, qty: int):
        pid = p["id"]
        while qty > 0:
            if self.bulk:
                b = self.bins.get(pid)
                if b is None or b["qty"] == 0:
                    if not self._refill_bin(p, iso):
                        self.events.append(["stockout", iso, tk, pid, qty])
                        return
                    b = self.bins[pid]
                take = min(qty, b["qty"])
                b["qty"] -= take
                self.events.append(["sale", iso, tk, pid, take, b["lot"]])
            else:
                lots = [l for l in self.lots[pid] if l["qty"] > 0]
                if not lots:
                    self.events.append(["stockout", iso, tk, pid, qty])
                    return
                lot = min(lots, key=lambda l: (l["expiry"], l["received"], l["id"]))
                take = min(qty, lot["qty"])
                lot["qty"] -= take
                self.events.append(["sale", iso, tk, pid, take, lot["id"]])
            qty -= take

    def run(self):
        mean_f = sum(WEEKDAY_FACTOR) / 6.0
        cum, tot = [], 0.0
        for p in self.cat:
            tot += p["share"]
            cum.append(tot)
        for d in range(self.days):
            day = STORE_START + timedelta(days=d)
            iso = day.isoformat()
            self.sweep(day)
            self.deliver(day, d == 0)
            f = WEEKDAY_FACTOR[day.weekday()]
            if f == 0:
                continue
            n_tickets = max(1, round(self.rng.gauss(TICKETS_PER_DAY * f / mean_f, 0.06 * TICKETS_PER_DAY)))
            for _ in range(n_tickets):
                self.ticket += 1
                n_lines = 1 + _poisson(self.rng, LINES_PER_TICKET - 1)
                chosen: list[dict] = []
                for _ in range(n_lines * 4):
                    if len(chosen) == n_lines:
                        break
                    r = self.rng.random() * tot
                    p = self.cat[min(len(cum) - 1, next(i for i, c in enumerate(cum) if r <= c))]
                    if p not in chosen:
                        chosen.append(p)
                for p in chosen:
                    self.sell(iso, self.ticket, p, _line_qty(p, self.rng))


def store_year(seed: int = DEFAULT_SEED, kind: str = "bulk", days: int = 365) -> tuple[dict, list[list]]:
    """Return (meta, events) for a small store. Events are compact rows, see meta['columns']."""
    s = _Store(kind, seed, days)
    s.run()
    return s.meta(), s.events


def _dumps(o) -> str:
    return json.dumps(o, ensure_ascii=False, separators=(",", ":"))


def write_jsonl(meta: dict, events: list[list], path: Path) -> None:
    """Header line then one event per line. `.gz` gives a byte-reproducible gzip (mtime 0)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    data = "\n".join([_dumps({"meta": meta})] + [_dumps(e) for e in events]) + "\n"
    raw = data.encode("utf-8")
    if path.suffix == ".gz":
        buf = io.BytesIO()
        with gzip.GzipFile(filename="", mode="wb", fileobj=buf, mtime=0) as g:
            g.write(raw)
        raw = buf.getvalue()
    path.write_bytes(raw)


def write_month_json(meta: dict, events: list[list], path: Path) -> None:
    """One JSON document, one event per line (readable diffs)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    body = ",\n".join(_dumps(e) for e in events)
    path.write_text(f'{{"meta":{_dumps(meta)},\n"events":[\n{body}\n]}}\n', encoding="utf-8")


def write_parcels(items: list[dict], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(items, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def read_jsonl(path: Path) -> tuple[dict, list[list]]:
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt", encoding="utf-8") as f:
        lines = [json.loads(l) for l in f if l.strip()]
    return lines[0]["meta"], lines[1:]


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="kilo_analytics.synthetic")
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("parcels", "store-year", "store-month"):
        sp = sub.add_parser(name)
        sp.add_argument("--out", required=True, type=Path)
        sp.add_argument("--seed", type=int, default=DEFAULT_SEED)
        if name == "parcels":
            sp.add_argument("--n", type=int, default=120)
        else:
            sp.add_argument("--kind", choices=["bulk", "produce"], default="bulk")
    sub.add_parser("fixtures")
    a = ap.parse_args(argv)
    fx = Path(__file__).resolve().parents[2] / "fixtures"
    if a.cmd == "parcels":
        write_parcels(parcels(a.seed, a.n), a.out)
    elif a.cmd == "store-year":
        write_jsonl(*store_year(a.seed, a.kind, 365), a.out)
    elif a.cmd == "store-month":
        write_month_json(*store_year(a.seed, a.kind, 30), a.out)
    else:
        write_parcels(parcels(DEFAULT_SEED, 120), fx / "parcels_sample.json")
        write_month_json(*store_year(DEFAULT_SEED, "bulk", 30), fx / "store_month_bulk.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
