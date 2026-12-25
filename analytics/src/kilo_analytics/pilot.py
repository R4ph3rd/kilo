"""Pilot datasets for K-PLT-057: a bulk store (about 300 products) and a greengrocer (about 120).

EVERYTHING HERE IS SYNTHETIC (seeded, no real customer or supplier data). Names, costs, demand
and shelf lives are documented assumptions (analytics/README.md, "Pilot datasets"), not evidence.

Run:  uv run python -m kilo_analytics.pilot        (writes fixtures/pilot_bulk.json and
                                                    fixtures/pilot_greengrocer.json)

Shape: one JSON object per store, each top-level key on its own line, each record of a list on
its own line. Dates are integer day offsets from a base day 0 (a Monday); times are store-local
"HH:MM:SS". Money is integer micro-euros (cost and price fields that feed pricing are strings),
quantities are integer grams or integer milli-units. No floats anywhere.
"""

from __future__ import annotations

import json
import math
import random
import sys
from fractions import Fraction
from pathlib import Path

from . import gs1
from .pricing import compute_price
from .orders_trial import build_orders
from .storefront import build_storefront
from .ticket import draw_order, price_ticket, refund_ticket

SCHEMA_VERSION = 1  # unchanged: K-ANA-009 only adds data on day 0 and the top-level key pending_price_reviews
DEFAULT_SEED = 20261218
SALE_DAYS = 28  # offsets -28 .. -1; offset -28 is a Monday
FIRST_DAY = -SALE_DAYS
# Load day (offset 0, K-ANA-009): no Z for that day, so « Clôture journalière » shows its tickets.
TODAY = 0
TODAY_TICKETS = {"bulk": 16, "greengrocer": 20}
TODAY_WINDOW = ("07:40", "09:10")  # ticket times; refunds follow within 30 minutes
TODAY_DELIVERY_TIME = "06:30:00"
TODAY_REFUND_OLD_TIME = "07:45:00"
PENDING_REVIEWS = {"bulk": 8, "greengrocer": 6}  # products with a purchase price rise left to validate
OPENING_FLOAT = 150_000_000
EURO = 1_000_000
CENT = 10_000

PINS = {"manager": "482913", "cashier1": "275846", "cashier2": "630519"}  # demo only

# (category, dlc_class derived like dlcClassOf: produce or DLC -> fresh, else dry)

# ------------------------------------------------------------------ catalogue definitions
# category -> dict(kind, saleUnit, names, variants, vat, dlc, allergens, cost (cents per sale
# unit, low-high), shelf (days, low-high), pack (units per pack for pieces; kg for weighed),
# median (g per line for weighed))
BULK_CATALOG = {
    "legumineuses": dict(kind="bulk", names=["Lentilles vertes", "Lentilles corail", "Lentilles blondes", "Pois chiches", "Haricots blancs", "Haricots rouges", "Pois cassés", "Fèves sèches"], variants=["", "bio"], cost=(250, 700), n=14, median=450),
    "cereales": dict(kind="bulk", names=["Riz basmati", "Riz complet", "Riz rond", "Quinoa", "Boulgour", "Épeautre", "Flocons d'avoine", "Millet", "Sarrasin"], variants=["", "bio"], cost=(200, 900), allergens=["gluten"], n=14, median=400),
    "farines": dict(kind="bulk", names=["Farine de blé T65", "Farine de blé T80", "Farine complète", "Farine de seigle", "Farine de sarrasin", "Farine de pois chiche"], variants=["", "bio"], cost=(140, 520), allergens=["gluten"], n=8, median=500),
    "fruits_secs": dict(kind="bulk", names=["Amandes", "Noix de cajou", "Noisettes", "Raisins secs", "Abricots secs", "Figues sèches", "Dattes", "Cranberries", "Noix"], variants=["", "bio"], cost=(700, 2400), allergens=["fruits à coque"], n=12, median=250),
    "epices": dict(kind="bulk", names=["Curcuma", "Cumin", "Paprika", "Cannelle", "Herbes de Provence", "Poivre noir"], variants=["", "bio"], cost=(1500, 4500), n=6, median=60),
    "pates": dict(kind="bulk", names=["Penne", "Spaghetti", "Coquillettes", "Fusilli", "Torsades"], variants=["", "complètes"], cost=(220, 480), allergens=["gluten"], n=6, median=500),
}
PACKAGED_BULK_STORE = {
    "legumineuses_pk": dict(names=["Lentilles vertes", "Pois chiches", "Haricots blancs"], variants=["500 g", "1 kg"], unit=(180, 420), pack=12, shelf=(150, 400), n=10),
    "cereales_pk": dict(names=["Riz basmati", "Quinoa", "Flocons d'avoine", "Semoule"], variants=["500 g", "1 kg", "bio 1 kg"], allergens=["gluten"], unit=(190, 520), pack=12, shelf=(150, 400), n=14),
    "pates_pk": dict(names=["Spaghetti", "Tagliatelles", "Macaroni", "Lasagnes"], variants=["500 g", "bio 500 g", "complètes 500 g"], allergens=["gluten", "oeufs"], unit=(150, 320), pack=12, shelf=(180, 500), n=14),
    "conserves": dict(names=["Tomates concassées", "Pois chiches cuits", "Lentilles cuisinées", "Maïs", "Haricots rouges cuits", "Ratatouille"], variants=["400 g", "bio 400 g"], unit=(90, 260), pack=12, shelf=(300, 700), n=30),
    "huiles_vinaigres": dict(names=["Huile d'olive", "Huile de tournesol", "Vinaigre de cidre", "Vinaigre balsamique", "Huile de colza", "Huile de sésame"], variants=["50 cl", "75 cl", "bio 50 cl"], unit=(250, 1250), pack=6, shelf=(240, 600), n=18),
    "epicerie_sucree": dict(names=["Confiture de fraise", "Confiture d'abricot", "Miel de fleurs", "Pâte à tartiner", "Chocolat noir", "Sirop d'érable", "Compote de pommes", "Purée d'amandes"], variants=["", "bio"], allergens=["fruits à coque"], unit=(250, 750), pack=6, shelf=(240, 700), n=30),
    "the_cafe": dict(names=["Thé vert", "Thé noir", "Infusion verveine", "Café moulu", "Café en grains", "Tisane tilleul", "Chicorée"], variants=["", "bio"], unit=(300, 800), pack=6, shelf=(240, 600), n=20),
    "boissons": dict(names=["Jus de pomme", "Jus d'orange", "Limonade", "Eau pétillante", "Cidre doux"], variants=["1 L", "bio 1 L", "25 cl"], unit=(110, 320), pack=6, shelf=(180, 400), n=18),
    "biscuits": dict(names=["Sablés", "Palets bretons", "Biscuits avoine", "Barres de céréales", "Galettes de riz", "Cookies"], variants=["", "bio"], allergens=["gluten", "lait", "oeufs"], unit=(180, 420), pack=12, shelf=(120, 300), n=24),
    "snacking_sale": dict(names=["Crackers", "Chips", "Houmous", "Olives", "Cacahuètes", "Pistaches"], variants=["", "bio"], allergens=["arachides"], unit=(200, 480), pack=12, shelf=(120, 300), n=20),
    "frais": dict(names=["Oeufs", "Yaourt nature", "Fromage de chèvre", "Beurre doux", "Fromage blanc", "Lait", "Tofu"], variants=["", "bio"], allergens=["lait"], unit=(150, 750), pack=12, shelf=(8, 30), n=24, dlc="DLC"),
    "droguerie": dict(names=["Lessive", "Liquide vaisselle", "Savon de Marseille", "Éponge", "Brosse à dents bambou", "Cotons lavables", "Sacs vrac coton"], variants=["", "écologique"], unit=(250, 950), pack=6, shelf=(400, 900), n=18, vat=2000),
}
GG_CATALOG = {
    "fruits": dict(names=["Pommes Gala", "Pommes Golden", "Pommes Pink Lady", "Poires Conférence", "Poires Williams", "Raisin blanc", "Raisin noir", "Fraises", "Cerises", "Pêches", "Abricots", "Nectarines", "Prunes", "Melon", "Pastèque", "Kiwis", "Figues"], variants=["", "bio"], cost=(180, 780), n=30, median=800, shelf=(4, 9)),
    "agrumes": dict(names=["Oranges", "Clémentines", "Citrons", "Pamplemousses", "Mandarines", "Citrons verts"], variants=["", "bio"], cost=(150, 420), n=9, median=900, shelf=(6, 12)),
    "fruits_exotiques": dict(names=["Bananes", "Ananas", "Mangues", "Avocats", "Papayes", "Grenades"], variants=["", "bio"], cost=(160, 520), n=6, median=700, shelf=(4, 9)),
    "legumes": dict(names=["Tomates grappe", "Tomates cerises", "Courgettes", "Carottes", "Pommes de terre", "Oignons", "Poireaux", "Aubergines", "Poivrons", "Concombres", "Choux-fleurs", "Brocolis", "Haricots verts", "Betteraves", "Radis", "Courges", "Céleris", "Navets", "Fenouil", "Épinards"], variants=["", "bio"], cost=(100, 480), n=34, median=900, shelf=(4, 10)),
    "salades_herbes": dict(names=["Salade batavia", "Laitue", "Roquette", "Mâche", "Persil", "Ciboulette", "Basilic", "Menthe", "Coriandre"], variants=["", "bio"], cost=(200, 700), n=14, median=250, shelf=(3, 6), piece=True),
    "champignons": dict(names=["Champignons de Paris", "Pleurotes", "Shiitakés"], variants=["", "bio"], cost=(500, 1200), n=3, median=300, shelf=(4, 8)),
}
GG_PACKAGED = {
    "epicerie_pk": dict(names=["Confiture de fraise", "Miel de fleurs", "Jus de pomme", "Huile d'olive", "Compote de pommes", "Cidre doux"], variants=["", "bio"], allergens=[], unit=(250, 700), pack=6, shelf=(240, 600), n=14),
    "frais_pk": dict(names=["Oeufs", "Fromage de chèvre", "Yaourt nature", "Beurre doux"], variants=["", "bio"], allergens=["lait"], unit=(200, 650), pack=12, shelf=(8, 25), n=10, dlc="DLC"),
}

BULK_SUPPLIERS = ["Grains du Midi", "Moulin Saint-Martin", "Épices et Fruits Secs du Nord", "Biocoop Logistique Sud", "Épicerie Fine Distribution", "Maison Verte Droguerie"]
GG_SUPPLIERS = ["Les Vergers de Provence", "Fruits et Primeurs Rungis", "Maraîchers du Val", "Crèmerie du Terroir"]
BULK_SUPPLIER_OF = {"legumineuses": 0, "cereales": 0, "farines": 1, "fruits_secs": 2, "epices": 2, "pates": 1,
                    "legumineuses_pk": 0, "cereales_pk": 0, "pates_pk": 1, "conserves": 3, "huiles_vinaigres": 4, "epicerie_sucree": 4,
                    "the_cafe": 3, "boissons": 4, "biscuits": 1, "snacking_sale": 4, "frais": 3, "droguerie": 5}
GG_SUPPLIER_OF = {"fruits": 0, "agrumes": 0, "fruits_exotiques": 1, "legumes": 2, "salades_herbes": 2, "champignons": 2, "epicerie_pk": 3, "frais_pk": 3}

BRANDS = ["", "Terroir", "Nature et Co"]
ORIGINS = ["France", "Espagne", "Italie", "Maroc", "Turquie", "Pérou", "Inde", "Allemagne"]

STORES = {
    "bulk": dict(
        name="Vrac et Vous (magasin d'essai)", address="12 rue des Tilleuls, 34000 Montpellier",
        siret="12345678900012", vat_number="FR00123456789", step=50_000,
        hours={0: ("14:00", "19:00"), 1: ("09:30", "19:30"), 2: ("09:30", "19:30"), 3: ("09:30", "19:30"), 4: ("09:30", "19:30"), 5: ("09:30", "19:30"), 6: None},
        weekday_factor={0: 0.6, 1: 0.9, 2: 1.0, 3: 1.0, 4: 1.2, 5: 1.5, 6: 0.0},
        tickets=85, lines_extra=1.8, delivery_weekdays=(1, 4), bin_cap=15_000, tare=(120, 250),
    ),
    "greengrocer": dict(
        name="Primeur du Marché (magasin d'essai)", address="3 place de la Halle, 31000 Toulouse",
        siret="12345678900029", vat_number="FR00987654321", step=100_000,
        hours={0: None, 1: ("08:00", "19:30"), 2: ("08:00", "19:30"), 3: ("08:00", "19:30"), 4: ("08:00", "19:30"), 5: ("08:00", "19:30"), 6: ("08:00", "13:00")},
        weekday_factor={0: 0.0, 1: 1.0, 2: 0.9, 3: 1.0, 4: 1.1, 5: 1.6, 6: 0.8},
        tickets=110, lines_extra=2.4, delivery_weekdays=(1, 3, 5), bin_cap=0, tare=(0, 0),
    ),
}
LEGAL = dict(
    receipt_footer="Merci de votre visite. Magasin d'essai : données fictives.",
    vat_mention="TVA incluse aux taux en vigueur.",
    returns_notice="Échange ou remboursement sous 7 jours sur présentation du ticket.",
    software_mention="Ticket édité par Kilo (version d'essai).",
)


def _sec(hhmm: str) -> int:
    h, m = hhmm.split(":")[:2]
    return int(h) * 3600 + int(m) * 60


def _hms(sec: int) -> str:
    return f"{sec // 3600:02d}:{sec % 3600 // 60:02d}:{sec % 60:02d}"


def _stamp(day: int, hms: str) -> str:
    return f"{day + 100:03d}T{hms}"  # sortable (offsets are > -100)


def _micros_str(x: int) -> str:
    return str(x)


def _gtin13(rng: random.Random, used: set[str]) -> str:
    while True:
        g = gs1.with_check_digit("3" + "".join(str(rng.randrange(10)) for _ in range(11)))
        if g not in used:
            used.add(g)
            return g


def _poisson(rng: random.Random, lam: float) -> int:
    limit, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= rng.random()
        if p <= limit:
            return k
        k += 1


# ------------------------------------------------------------------ catalogue
def _expand(rng: random.Random, spec: dict) -> list[tuple[str, str]]:
    """(name, variant) pairs, distinct, exactly spec['n'] of them (or fewer if exhausted)."""
    brands = BRANDS if "unit" in spec else [""]  # packaged goods come in several brands
    pairs = [(f"{n} {b}".strip(), v) for n in spec["names"] for v in spec["variants"] for b in brands]
    rng.shuffle(pairs)
    return pairs[: spec["n"]]


def _build_catalog(kind: str, rng: random.Random):
    bulk = kind == "bulk"
    store = STORES[kind]
    suppliers_names = BULK_SUPPLIERS if bulk else GG_SUPPLIERS
    sup_of = BULK_SUPPLIER_OF if bulk else GG_SUPPLIER_OF
    suppliers = [{"ref": f"sup-{i + 1:02d}", "name": n, "siret": f"9876543210{i:04d}", "lead_time_days": 2 + i % 3}
                 for i, n in enumerate(suppliers_names)]
    products, sps, containers = [], [], []
    used_gtin: set[str] = set()
    item_code = 100
    categories: dict[str, str] = {}

    def add_product(cat, name, pkind, unit, vat, dlc_kind, allergens, loss, origin, cost_unit_micros, pack_amount, gtin, sup_idx, median, shelf, pack_label):
        nonlocal item_code
        pref = f"prd-{len(products) + 1:03d}"
        p = {"ref": pref, "name": name, "category": cat, "kind": pkind, "sale_unit": unit, "vat_bps": vat,
             "allergens": allergens, "default_origin": origin, "dlc_kind": dlc_kind, "loss_bps": loss,
             "item_code": None, "gtin": gtin, "low_stock_threshold": None, "median_line": median, "shelf_days": list(shelf)}
        if unit == "kg":
            p["item_code"] = str(item_code)
            item_code += 1
        products.append(p)
        pack_price = cost_unit_micros * pack_amount  # per pack, micros (cost is per kg or per piece)
        sp = {"ref": f"sp-{len(sps) + 1:03d}", "supplier": suppliers[sup_idx]["ref"], "product": pref,
              "supplier_code": f"{suppliers[sup_idx]['ref'][-2:]}-{len(sps) + 1:05d}", "gtin": gtin,
              "pack_size_grams": pack_amount * 1000 if unit == "kg" else None,
              "pack_size_units": pack_amount * 1000 if unit == "piece" else None,  # milli-units
              "purchase_price_ht_micros": _micros_str(pack_price), "pack_label": pack_label}
        sps.append(sp)
        return p

    # weighed / bulk-bin products
    primary = BULK_CATALOG if bulk else GG_CATALOG
    for cat, spec in primary.items():
        categories[cat] = "fresh" if not bulk else "dry"
        for name, variant in _expand(rng, spec):
            full = f"{name} {variant}".strip()
            cost_kg_micros = rng.randrange(spec["cost"][0], spec["cost"][1] + 1, 5) * CENT
            if bulk:
                pack_kg = rng.choice([5, 10, 25]) if spec["median"] >= 250 else rng.choice([1, 5])
                p = add_product(cat, full, "bulk", "kg", 550, "DDM", spec.get("allergens", []), 100, "France" if rng.random() < 0.5 else rng.choice(ORIGINS),
                                cost_kg_micros, pack_kg, None, sup_of[cat], spec["median"], (150, 400), f"sac {pack_kg} kg")
                containers.append({"ref": f"bin-{len(containers) + 1:03d}", "code": f"BAC-{len(containers) + 1:03d}", "product": p["ref"],
                                   "label": f"Bac {full}", "tare_grams": rng.randrange(store["tare"][0], store["tare"][1] + 1, 10)})
            else:
                piece = spec.get("piece") and rng.random() < 0.6
                if piece:
                    bunch = rng.choice([10, 12, 15])
                    add_product(cat, full + " (botte)", "produce", "piece", 550, "DLC", [], 300, rng.choice(ORIGINS[:3]),
                                cost_kg_micros // 4, bunch, None, sup_of[cat], 1000, spec["shelf"], f"cagette {bunch}")
                else:
                    pack_kg = rng.choice([5, 6, 10])
                    add_product(cat, full, "produce", "kg", 550, "DLC", [], 500 if cat in ("fruits", "salades_herbes") else 300,
                                rng.choice(ORIGINS[:4]), cost_kg_micros, pack_kg, None, sup_of[cat], spec["median"], spec["shelf"], f"cagette {pack_kg} kg")
    # packaged products
    pk = PACKAGED_BULK_STORE if bulk else GG_PACKAGED
    for cat, spec in pk.items():
        dlc = spec.get("dlc", "DDM")
        categories[cat] = "fresh" if dlc == "DLC" else "dry"
        for name, variant in _expand(rng, spec):
            full = f"{name} {variant}".strip()
            unit_cost = rng.randrange(spec["unit"][0], spec["unit"][1] + 1, 5) * CENT // 1  # cents -> micros of a piece
            add_product(cat, full, "packaged", "piece", spec.get("vat", 550), dlc, spec.get("allergens", []), 0, "France",
                        unit_cost, spec["pack"], _gtin13(rng, used_gtin), sup_of[cat], 1000, spec["shelf"], f"carton {spec['pack']}")
    return suppliers, products, sps, containers, categories


# ------------------------------------------------------------------ pricing
def sale_price(product: dict, sp_pack_price: int, pack_amount: float | int, rules: dict, step: int) -> int:
    """Price TTC in micros per sale unit (kg or piece) via the pricing reference."""
    amount = Fraction(pack_amount)
    rule = rules["categories"].get(product["category"], rules["store"])
    r = compute_price(
        parcel_price_ht=_dec(sp_pack_price),
        approach_rate="0", net_qty=str(_dec_q(amount)), loss_rate=_bps_dec(product["loss_bps"]),
        target_margin_rate=_bps_dec(rule["target_margin_bps"]), vat_rate=_bps_dec(product["vat_bps"]),
        step=_dec(step),
    )
    return int(r.rounded_ttc * EURO)


def _dec(micros: int) -> str:
    return f"{micros // EURO}.{micros % EURO:06d}"


def _dec_q(x: Fraction) -> str:
    return f"{x.numerator // x.denominator}.{(x.numerator % x.denominator) * 1000 // x.denominator:03d}"


def _bps_dec(b: int) -> str:
    return f"{b // 10000}.{b % 10000:04d}"


# ------------------------------------------------------------------ simulation
def build(kind: str, seed: int = DEFAULT_SEED) -> dict:
    rng = random.Random(f"pilot-{kind}-{seed}")
    store = STORES[kind]
    suppliers, products, sps, containers, categories = _build_catalog(kind, rng)
    sp_of = {sp["product"]: sp for sp in sps}
    bin_of = {c["product"]: c for c in containers}
    by_ref = {p["ref"]: p for p in products}

    rules = {"store": {"target_margin_bps": 3000, "floor_margin_bps": 2000, "step_micros": store["step"]},
             "categories": {}}
    for cat, tgt in ({"fruits_secs": 3500, "epices": 4000, "droguerie": 3500} if kind == "bulk" else {"fruits_exotiques": 3500, "salades_herbes": 4000}).items():
        rules["categories"][cat] = {"target_margin_bps": tgt, "floor_margin_bps": 2000, "step_micros": store["step"]}

    pack_amount = {sp["product"]: (sp["pack_size_grams"] // 1000 if sp["pack_size_grams"] else sp["pack_size_units"] // 1000) for sp in sps}
    pack_price = {sp["product"]: int(sp["purchase_price_ht_micros"]) for sp in sps}
    cur_price = {p["ref"]: sale_price(p, pack_price[p["ref"]], pack_amount[p["ref"]], rules, store["step"]) for p in products}

    # demand model: Zipf popularity over a shuffled order, expected lines/day, mean line size
    order = list(range(len(products)))
    rng.shuffle(order)
    weight = {products[i]["ref"]: 1.0 / (rank + 1) ** 0.8 for rank, i in enumerate(order)}
    wsum = sum(weight.values())
    open_days = [d for d in range(FIRST_DAY, 0) if store["hours"][d % 7]]
    mean_factor = sum(store["weekday_factor"][d % 7] for d in open_days) / len(open_days)
    lines_per_day = store["tickets"] * (1 + store["lines_extra"])

    def mean_qty(p):
        return p["median_line"] * 1.12 if p["sale_unit"] == "kg" else 1250
    lam = {p["ref"]: lines_per_day * mean_factor * weight[p["ref"]] / wsum * mean_qty(p) for p in products}  # per open day, grams or milli
    cdf, acc = [], 0.0
    refs = [p["ref"] for p in products]
    for r in refs:
        acc += weight[r]
        cdf.append(acc)

    def pick_product(r: random.Random) -> str:
        x = r.random() * acc
        lo, hi = 0, len(cdf) - 1
        while lo < hi:
            mid = (lo + hi) // 2
            if cdf[mid] < x:
                lo = mid + 1
            else:
                hi = mid
        return refs[lo]

    # price-change plan: about 6 % of products get a pack price rise on a delivery from day -14
    raisers = {r: rng.choice([104, 108, 112]) for r in rng.sample(refs, max(1, len(refs) // 16))}

    lots: dict[str, dict] = {}  # line ref -> lot
    remaining: dict[str, int] = {}
    by_product_lots: dict[str, list[str]] = {r: [] for r in refs}
    deliveries, bin_fills, prices, losses, sales, refunds, closes = [], [], [], [], [], [], []
    last_fill: dict[str, dict[str, str]] = {r: {} for r in refs}
    bin_content = {r: 0 for r in bin_of}

    for p in products:
        prices.append({"day": FIRST_DAY, "time": "06:45:00", "product": p["ref"], "price_ttc_micros": cur_price[p["ref"]], "reason": "initial"})

    tnum = 0
    tickets_of_day: dict[int, list[dict]] = {}
    sold_net: dict[str, int] = {r: 0 for r in refs}

    def stock(ref: str) -> int:
        return sum(remaining[l] for l in by_product_lots[ref])

    wd_ds = store["delivery_weekdays"]

    def days_to_next_delivery(d: int) -> int:
        n, x = 0, d
        while True:
            x += 1
            if x >= 0:
                return max(n, 1)
            if store["hours"][x % 7]:
                n += 1
            if x % 7 in wd_ds:
                return max(n, 1)

    pending_reviews: list[dict] = []
    for day in range(FIRST_DAY, TODAY + 1):
        wd = day % 7
        # ---- expired lots written off the day after expiry
        for ref in refs:
            for lref in list(by_product_lots[ref]):
                lot = lots[lref]
                if lot["expiry_day"] is not None and lot["expiry_day"] < day and remaining[lref] > 0:
                    losses.append({"day": day, "time": "07:00:00", "lot_line": lref, "product": ref, "quantity": remaining[lref], "reason": "péremption"})
                    remaining[lref] = 0
        # ---- deliveries
        if day == TODAY:
            # one early delivery of the products whose purchase price rose: the proposal stays open
            candidates = [r for r in refs if r not in raisers]
            weights_c = sorted(candidates, key=lambda r: (-weight[r], r))[:PENDING_REVIEWS[kind] * 3]
            pend = set(rng.sample(weights_c, PENDING_REVIEWS[kind]))
            pend_pct = {r: rng.choice([106, 109, 112, 115]) for r in sorted(pend)}
        if day == FIRST_DAY or (day < TODAY and wd in wd_ds) or day == TODAY:
            horizon = 10 if day == FIRST_DAY else days_to_next_delivery(day) + 1 if day < TODAY else 3
            per_sup: dict[str, list[dict]] = {}
            for p in products:
                ref = p["ref"]
                if day == TODAY and ref not in pend:
                    continue
                sp = sp_of[ref]
                shelf_lo, shelf_hi = p["shelf_days"]
                shelf = rng.randint(shelf_lo, shelf_hi)
                cover = min(horizon, max(2, shelf - 2)) if p["dlc_kind"] == "DLC" else horizon + (4 if day != FIRST_DAY else 8)
                need = lam[ref] * cover * 1.1 - stock(ref)
                pack_units = pack_amount[ref] * 1000
                if need < 0.35 * pack_units and not (day == FIRST_DAY and need > 0) and day != TODAY:
                    continue
                packs = max(1, math.ceil(need / pack_units))
                if p["dlc_kind"] == "DLC" and packs * pack_units > lam[ref] * (shelf - 1) * 1.5 and packs > 1:
                    packs = max(1, int(lam[ref] * (shelf - 1) * 1.5 // pack_units))
                if day == TODAY:
                    old_ttc = cur_price[ref]
                    pack_price[ref] = pack_price[ref] * pend_pct[ref] // 100 // 10_000 * 10_000
                    new_ttc = sale_price(p, pack_price[ref], pack_amount[ref], rules, store["step"])
                    pending_reviews.append({"product": ref, "delivery_line": None, "cost_change_pct": pend_pct[ref] - 100,
                                            "current_price_ttc_micros": old_ttc, "proposed_price_ttc_micros": new_ttc})
                elif ref in raisers and day >= -14 and cur_price[ref] and not p.get("_raised"):
                    pack_price[ref] = pack_price[ref] * raisers[ref] // 100 // 10_000 * 10_000
                    p["_raised"] = True
                    new_price = sale_price(p, pack_price[ref], pack_amount[ref], rules, store["step"])
                    if new_price != cur_price[ref]:
                        cur_price[ref] = new_price
                        prices.append({"day": day, "time": "06:45:00", "product": ref, "price_ttc_micros": new_price, "reason": "cost_change"})
                lref = f"dl-{day + 100:03d}-{len(per_sup.get(sp['supplier'], [])) + 1:03d}-{sp['supplier'][-2:]}"
                expiry_day = None
                if p["dlc_kind"] in ("DLC", "DDM"):
                    expiry_day = day + shelf
                qty = packs * pack_units
                lotnum = None if p["kind"] == "produce" else f"{sp['supplier'][-2:]}{day + 100:03d}{len(lots) % 1000:03d}"
                line = {"ref": lref, "supplier_product": sp["ref"], "product": ref, "pack_count": packs,
                        "net_weight_grams": qty if p["sale_unit"] == "kg" else None,
                        "net_units": qty if p["sale_unit"] == "piece" else None,
                        "price_micros": _micros_str(pack_price[ref]), "lot_number": lotnum,
                        "expiry_day": expiry_day, "expiry_kind": p["dlc_kind"] if expiry_day is not None else None,
                        "origin": p["default_origin"], "to_bin": False, "bin": None}
                per_sup.setdefault(sp["supplier"], []).append(line)
                if day == TODAY:
                    pending_reviews[-1]["delivery_line"] = lref
                lots[lref] = {"ref": lref, "product": ref, "expiry_day": expiry_day, "received_day": day, "id": lref,
                              "productId": ref, "openingQty": qty, "expiry": None if expiry_day is None else f"{expiry_day + 1000:04d}",
                              "receivedAt": _stamp(day, "06:30:00")}
                remaining[lref] = qty
                by_product_lots[ref].append(lref)
            for sup in suppliers:
                if sup["ref"] in per_sup:
                    sidx = int(sup["ref"][-2:])
                    deliveries.append({"ref": f"bl-{day + 100:03d}-{sidx:02d}", "supplier": sup["ref"],
                                       "number": f"BL-{sidx:02d}-{day + 100:03d}", "day": day, "time": "06:30:00", "lines": per_sup[sup["ref"]]})
        # ---- sales
        hours = store["hours"][wd] if day < TODAY else TODAY_WINDOW  # load day: the weekday of day 0 is unknown
        if not hours:
            continue
        times = []
        if day == TODAY:
            o, c = _sec(hours[0]), _sec(hours[1])
            times = sorted(rng.randrange(o, c) for _ in range(TODAY_TICKETS[kind]))
        else:
            o, c = _sec(hours[0]), _sec(hours[1]) - 600
            n_tickets = max(5, round(store["tickets"] * store["weekday_factor"][wd] * (1 + rng.gauss(0, 0.06))))
            for _ in range(n_tickets):
                if rng.random() < 0.5:
                    t = rng.gauss(o + (c - o) * 0.25, (c - o) * 0.12)
                else:
                    t = rng.gauss(o + (c - o) * 0.78, (c - o) * 0.12)
                times.append(int(min(max(t, o), c)))
            times.sort()
        day_tickets: list[dict] = []
        cash_in = 0
        for t in times:
            hms = _hms(t)
            stamp = _stamp(day, hms)
            n_lines = 1 + _poisson(rng, store["lines_extra"])
            chosen: list[str] = []
            lines_out, engine_lines = [], []
            fills_now = []
            for _ in range(n_lines):
                ref = pick_product(rng)
                if ref in chosen:
                    continue
                p = by_ref[ref]
                avail = stock(ref)
                if avail <= 0:
                    continue
                if p["sale_unit"] == "kg":
                    net = int(min(max(rng.lognormvariate(math.log(p["median_line"]), 0.5), 50), 3000) // 10 * 10)
                    net = min(net, avail // 10 * 10)
                    if net < 50:
                        continue
                    tare = bin_of[ref]["tare_grams"] if ref in bin_of else 0
                    qty = net
                else:
                    pieces = rng.choices([1, 2, 3], [80, 15, 5])[0]
                    qty = min(pieces * 1000, avail // 1000 * 1000)
                    if qty < 1000:
                        continue
                    tare = 0
                # refill the bin (a fill event just before the ticket)
                if ref in bin_of and bin_content[ref] < qty:
                    cand = [l for l in by_product_lots[ref] if remaining[l] > 0 and (lots[l]["expiry_day"] is None or lots[l]["expiry_day"] >= day)]
                    cand.sort(key=lambda l: (lots[l]["expiry_day"] is None, lots[l]["expiry_day"] or 0, lots[l]["received_day"], l))
                    if cand:
                        fill_qty = min(store["bin_cap"], remaining[cand[0]])
                        fill_qty = max(fill_qty, min(remaining[cand[0]], qty))
                        ftime = _hms(max(t - 1 - len(fills_now), 0))
                        fills_now.append({"day": day, "time": ftime, "container": bin_of[ref]["ref"], "lot_line": cand[0], "quantity_grams": fill_qty})
                        last_fill[ref][cand[0]] = _stamp(day, ftime)
                        bin_content[ref] += fill_qty
                # draw stock (same order as the product: latest fill lot first, then FEFO)
                live = [lots[l] for l in by_product_lots[ref] if remaining[l] > 0 and (lots[l]["expiry_day"] is None or lots[l]["expiry_day"] >= day)]
                left = qty
                for lot in draw_order(live, last_fill[ref]):
                    take = min(left, remaining[lot["ref"]])
                    remaining[lot["ref"]] -= take
                    left -= take
                    if not left:
                        break
                drawn = qty - left  # stock was checked above, so left is 0
                if ref in bin_of:
                    bin_content[ref] = max(0, bin_content[ref] - drawn)
                sold_net[ref] += drawn
                chosen.append(ref)
                if p["sale_unit"] == "kg":
                    lines_out.append({"product": ref, "kind": "weight", "gross_grams": drawn + tare, "tare_grams": tare})
                    engine_lines.append({"kind": "weight", "vatBps": p["vat_bps"], "grossGrams": drawn + tare, "tareGrams": tare, "pricePerKgMicros": cur_price[ref]})
                else:
                    lines_out.append({"product": ref, "kind": "unit", "quantity_milli": drawn})
                    engine_lines.append({"kind": "unit", "vatBps": p["vat_bps"], "quantityMilli": drawn, "unitPriceMicros": cur_price[ref]})
            if not lines_out:
                continue
            bin_fills.extend(fills_now)
            priced = price_ticket({"lines": engine_lines})
            total = priced["totalMicros"]
            payments, change = _payments(rng, total)
            tnum += 1
            cashier = rng.choice(["cashier1", "cashier2"]) if rng.random() < 0.93 else "manager"
            ticket = {"ref": f"tk-{tnum:05d}", "day": day, "time": hms, "cashier": cashier, "lines": lines_out,
                      "payments": payments, "expected_total_micros": total, "expected_change_micros": change}
            sales.append(ticket)
            ticket["_priced"] = priced
            ticket["_engine"] = engine_lines
            day_tickets.append(ticket)
            tickets_of_day.setdefault(day, []).append(ticket)
            cash_in += sum(p_["amount_micros"] for p_ in payments if p_["method"] == "cash") - change
        # ---- refunds: about 1.5 % of the day's tickets, an hour or more after the sale
        cash_out = 0
        if day == TODAY:
            refunds.extend(_today_refunds(rng, tickets_of_day, refunds))
        for tk in (day_tickets if day < TODAY else []):
            if rng.random() > 0.015:
                continue
            idx = rng.randrange(len(tk["lines"]))
            ln = tk["lines"][idx]
            eng = tk["_engine"][idx]
            sold = eng["quantityMilli"] if eng["kind"] == "unit" else eng["grossGrams"] - eng["tareGrams"]
            q = sold if rng.random() < 0.5 or sold < 200 else (sold // 2 // 10 * 10 if eng["kind"] == "weight" else max(1000, sold // 2 // 1000 * 1000))
            if q <= 0 or q > sold:
                q = sold
            r = refund_ticket({"lines": tk["_engine"]}, tk["_priced"]["paidLineTotalsMicros"], [], [{"lineIndex": idx, "quantity": q}])
            method = "cash" if any(p_["method"] == "cash" for p_ in tk["payments"]) else tk["payments"][0]["method"]
            tsec = min(_sec(tk["time"][:5]) + rng.randrange(3600, 7200), _sec(hours[1]) - 60)
            if tsec <= _sec(tk["time"][:5]):
                continue
            refunds.append({"ref": f"rf-{len(refunds) + 1:03d}", "ticket": tk["ref"], "day": day, "time": _hms(tsec), "cashier": "manager",
                            "method": method, "lines": [{"line_index": idx, "quantity": q}], "expected_amount_micros": r["amountMicros"]})
            if method == "cash":
                cash_out += r["amountMicros"]
        if day == TODAY:
            continue  # no Z on the load day: the daily close is left to the user
        closes.append({"day": day, "time": _hms(_sec(hours[1]) + 900), "opening_float_micros": OPENING_FLOAT,
                       "counted_cash_micros": OPENING_FLOAT + cash_in - cash_out})
    for t in sales:
        t.pop("_priced", None)
        t.pop("_engine", None)
    for p in products:
        p.pop("_raised", None)

    sales.sort(key=lambda t: (t["day"], t["time"], t["ref"]))
    refunds.sort(key=lambda r: (r["day"], r["time"], r["ref"]))
    bin_fills.sort(key=lambda f: (f["day"], f["time"]))
    for p in products:
        p.pop("median_line")
        p.pop("shelf_days")
    storefront = build_storefront(kind, seed, products, cur_price, store)
    return {
        "schema_version": SCHEMA_VERSION,
        "kind": kind,
        "seed": seed,
        "conventions": {"base_day": "day 0 is a Monday; sales on offsets -28..-1 (offset -28 is a Monday); lists are in time order",
                        "money": "integer micro-euros; purchase prices and delivery prices are decimal strings",
                        "quantities": "integer grams (kg products) or integer milli-units (piece products)",
                        "times": "store-local HH:MM:SS (Europe/Paris)", "synthetic": True},
        "store": {"name": store["name"], "address": store["address"], "siret": store["siret"], "vat_number": store["vat_number"], **LEGAL,
                  "step_micros": store["step"], "opening_hours": {str(k): (None if v is None else list(v)) for k, v in store["hours"].items()},
                  "opening_float_micros": OPENING_FLOAT},
        "users": [{"ref": "manager", "name": "Alex Gérant", "role": "manager", "pin": PINS["manager"]},
                  {"ref": "cashier1", "name": "Sam Caisse", "role": "cashier", "pin": PINS["cashier1"]},
                  {"ref": "cashier2", "name": "Lou Caisse", "role": "cashier", "pin": PINS["cashier2"]}],
        "categories": [{"name": n, "dlc_class": c} for n, c in sorted(categories.items())],
        "price_rules": rules,
        "suppliers": suppliers,
        "products": products,
        "supplier_products": [{k: v for k, v in sp.items()} for sp in sps],
        "containers": containers,
        "deliveries": deliveries,
        "bin_fills": bin_fills,
        "prices": prices,
        "losses": losses,
        "sales": sales,
        "refunds": refunds,
        "closes": closes,
        "pending_price_reviews": pending_reviews,
        "storefront": storefront,
        "orders": build_orders(kind, seed, products, cur_price, store, storefront),
    }


def _today_refunds(rng: random.Random, tickets_of_day: dict[int, list[dict]], done: list[dict]) -> list[dict]:
    """Two refunds dated on the load day: one of a ticket of the same morning (20 to 30 minutes
    after the sale), one of a ticket from two days earlier (early in the morning)."""
    already = {r["ticket"] for r in done}
    out: list[dict] = []
    plans = [(TODAY - 2, TODAY_REFUND_OLD_TIME), (TODAY, None)]
    for src_day, fixed_time in plans:
        pool = [t for t in tickets_of_day.get(src_day, []) if t["ref"] not in already and t["time"] < "09:00:00"] if src_day == TODAY \
            else [t for t in tickets_of_day.get(src_day, []) if t["ref"] not in already]
        tk = pool[rng.randrange(len(pool))]
        idx = rng.randrange(len(tk["lines"]))
        eng = tk["_engine"][idx]
        sold = eng["quantityMilli"] if eng["kind"] == "unit" else eng["grossGrams"] - eng["tareGrams"]
        r = refund_ticket({"lines": tk["_engine"]}, tk["_priced"]["paidLineTotalsMicros"], [], [{"lineIndex": idx, "quantity": sold}])
        method = "cash" if any(p_["method"] == "cash" for p_ in tk["payments"]) else tk["payments"][0]["method"]
        tm = fixed_time or _hms(_sec(tk["time"][:5]) + 1200 + rng.randrange(0, 600))
        out.append({"ref": f"rf-{len(done) + len(out) + 1:03d}", "ticket": tk["ref"], "day": TODAY, "time": tm, "cashier": "manager",
                    "method": method, "lines": [{"line_index": idx, "quantity": sold}], "expected_amount_micros": r["amountMicros"]})
        already.add(tk["ref"])
    return out


def _payments(rng: random.Random, total: int) -> tuple[list[dict], int]:
    """(payments, change). Cash tender rounded up to 5 EUR or exact, card exact, split sometimes."""
    x = rng.random()
    if total >= 20 * EURO and x < 0.04:
        return [{"method": "cheque", "amount_micros": total}], 0
    if total >= 15 * EURO and x < 0.10:
        cash = max(1, total // 3 // EURO) * EURO
        return [{"method": "cash", "amount_micros": cash}, {"method": "card", "amount_micros": total - cash}], 0
    if x < 0.45:
        step = 5 * EURO if rng.random() < 0.6 else EURO
        tender = -(-total // step) * step if rng.random() < 0.85 else total
        return [{"method": "cash", "amount_micros": tender}], tender - total
    return [{"method": "card", "amount_micros": total}], 0


# ------------------------------------------------------------------ output
def dumps(d: dict) -> str:
    """One top-level key per line; each record of a list on its own line. Deterministic."""
    parts = []
    for k, v in d.items():
        if isinstance(v, list):
            body = ",\n".join("  " + json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in v)
            parts.append(f" {json.dumps(k)}:[\n{body}\n ]" if v else f" {json.dumps(k)}:[]")
        else:
            parts.append(f" {json.dumps(k)}:{json.dumps(v, ensure_ascii=False, separators=(',', ':'))}")
    return "{\n" + ",\n".join(parts) + "\n}\n"


FILES = {"bulk": "pilot_bulk.json", "greengrocer": "pilot_greengrocer.json"}


def write(out_dir: Path | None = None, seed: int = DEFAULT_SEED) -> list[Path]:
    out_dir = out_dir or Path(__file__).resolve().parents[2] / "fixtures"
    paths = []
    for kind, fname in FILES.items():
        p = out_dir / fname
        p.write_text(dumps(build(kind, seed)), encoding="utf-8", newline="\n")
        paths.append(p)
    return paths


if __name__ == "__main__":
    for path in write():
        print(path, path.stat().st_size, "bytes", file=sys.stderr)
