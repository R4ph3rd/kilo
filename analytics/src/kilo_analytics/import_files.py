"""Synthetic import files for the catalogue and sales history import (K-ANA-015).

Run: ``uv run python -m kilo_analytics.import_files`` (writes ``analytics/fixtures/import/``).

Everything is invented: suppliers, products, codes (GS1 prefix 952, reserved for examples), SIRET
numbers starting with nine zeros, and placeholder cashier and customer values. No file layout of any
vendor is reproduced: headers are plain French words.

``expected.json`` is computed here from the generator's own records (the truth), never from the
TypeScript implementation. The rules applied are those of ``docs/modules/platform.md``.

Assumptions (choices, not measurements): one store selling bulk, produce and packaged goods; open
Monday to Saturday; 5 to 9 tickets a day, 1 to 3 lines a ticket; line amount = quantity x price,
rounded half up to the cent; selling price = twice the purchase price plus VAT, rounded up to 0.05.
"""

from __future__ import annotations

import argparse
import json
import random
from datetime import date, timedelta
from decimal import ROUND_CEILING, ROUND_HALF_UP, Decimal
from pathlib import Path

SEED = 42
DEFAULT_OUT = Path(__file__).resolve().parents[2] / "fixtures" / "import"
SOURCE = "ancienne-caisse"
VAT = "5,5"
VAT_BPS = 550
STEP = Decimal("0.05")

# field -> header. The order of a dict is the order of the columns.
SUPPLIER_COLS = {
    "externalId": "Code fournisseur",
    "name": "Raison sociale",
    "siret": "Siret",
    "leadTimeDays": "Delai de livraison",
}
PRODUCT_COLS = {
    "externalId": "Code article",
    "name": "Désignation",
    "category": "Famille",
    "kind": "Type de produit",
    "unit": "Unité de vente",
    "vatRate": "Taux TVA",
    "allergens": "Allergènes",
    "origin": "Origine",
    "dlcKind": "Type de date",
    "itemCode": "Code balance",
    "gtin": "Code barres",
    "sellingPriceTtc": "Prix de vente TTC",
    "supplierExternalId": "Code fournisseur",
    "supplierName": "Nom fournisseur",
    "supplierCode": "Référence fournisseur",
    "purchasePriceHt": "Prix achat HT",
    "packSizeKg": "Colisage kg",
    "packSizeUnits": "Colisage",
}
REFERENCE_COLS = {
    "productExternalId": "Code article",
    "supplierExternalId": "Code fournisseur",
    "supplierName": "Nom fournisseur",
    "supplierCode": "Référence fournisseur",
    "gtin": "Code barres",
    "purchasePriceHt": "Prix achat HT",
    "packSizeKg": "Colisage kg",
    "packSizeUnits": "Colisage",
}
STOCK_COLS = {
    "externalId": "Code article",
    "gtin": "Code barres",
    "name": "Désignation",
    "unit": "Unité",
    "quantity": "Stock actuel",
    "lotNumber": "Numéro de lot",
    "expiry": "DLC",
    "dlcKind": "Type de date",
}
SALES_COLS = {
    "date": "Date vente",
    "ticketId": "Numéro ticket",
    "externalId": "Code article",
    "name": "Désignation",
    "gtin": "Code barres",
    "itemCode": "Code balance",
    "quantity": "Quantité",
    "unit": "Unité",
    "totalTtc": "Total TTC",
    "vatRate": "Taux TVA",
}
# Present in the sales files and never imported (invariant 10, FISCAL).
EXCLUDED_HEADERS = ["Vendeur", "Mode de paiement"]
CUSTOMER_HEADERS = ["Client"]

ENTITIES = ("supplier", "product", "reference", "stock")
ACTIONS = ("create", "update", "unchanged", "conflict", "rejected")


# ---------------------------------------------------------------- values


def check_digit(body: str) -> str:
    total = sum(int(d) * (3 if i % 2 == 0 else 1) for i, d in enumerate(reversed(body)))
    return str((10 - total % 10) % 10)


def gtin13(body12: str) -> str:
    assert len(body12) == 12
    return body12 + check_digit(body12)


def fr(value: Decimal, places: int = 2) -> str:
    return f"{value:.{places}f}".replace(".", ",")


def micros(value: Decimal) -> int:
    return int(value * 1_000_000)


def fr_date(d: date) -> str:
    return d.strftime("%d/%m/%Y")


def sell_price(purchase_ht: Decimal) -> Decimal:
    ttc = purchase_ht * 2 * (1 + Decimal(VAT_BPS) / 10_000)
    return (ttc / STEP).to_integral_value(rounding=ROUND_CEILING) * STEP


def csv_bytes(headers: list[str], rows: list[list[str]], sep: str, encoding: str, bom: bool = False) -> bytes:
    def cell(c: str) -> str:
        return '"' + c.replace('"', '""') + '"' if sep in c or '"' in c or "\n" in c else c

    text = "".join(sep.join(cell(c) for c in r) + "\r\n" for r in [headers, *rows])
    return (b"\xef\xbb\xbf" if bom else b"") + text.encode(encoding)


def table(cols: dict[str, str], records: list[dict]) -> list[list[str]]:
    return [[str(r.get(f, "")) for f in cols] for r in records]


def empty_counts() -> dict:
    return {e: {a: 0 for a in ACTIONS} for e in ENTITIES}


def issue(cols: dict[str, str], line: int, field: str | None, code: str, severity: str) -> dict:
    return {"line": line, "column": None if field is None else cols[field], "code": code, "severity": severity}


def file_entry(cols: dict[str, str], sep: str, encoding: str, rows: int, built: int, issues: list[dict], **extra) -> dict:
    separator = {";": ";", "\t": "\t", ",": ","}[sep]
    headers = [*cols.values(), *extra.pop("extra_headers", [])]
    return {
        "encoding": encoding.replace("cp1252", "windows-1252"),
        "separator": separator,
        "headers": headers,
        "mapping": dict(cols),
        "dataRows": rows,
        "builtRows": built,
        "issues": sorted(issues, key=lambda i: (i["line"], i["column"] or "", i["code"])),
        **extra,
    }


# ---------------------------------------------------------------- catalogue truth

BULK = [
    "Lentilles vertes", "Lentilles corail", "Pois chiches", "Haricots rouges", "Riz long complet",
    "Riz rond", "Quinoa blond", "Semoule fine", "Flocons d'avoine", "Farine de blé T65",
    "Farine de sarrasin", "Sucre de canne", "Gros sel", "Amandes décortiquées", "Noisettes",
    "Raisins secs", "Abricots secs", "Coquillettes",
]
PRODUCE = [
    ("Pommes Gala", "kg"), ("Poires Conférence", "kg"), ("Tomates rondes", "kg"), ("Carottes", "kg"),
    ("Oignons jaunes", "kg"), ("Pommes de terre", "kg"), ("Courgettes", "kg"), ("Citrons", "kg"),
    ("Salade batavia", "pièce"), ("Concombre", "pièce"), ("Avocat", "pièce"), ("Melon", "pièce"),
]
PACKAGED = [
    "Huile d'olive 50 cl", "Confiture de fraise 370 g", "Miel de fleurs 500 g", "Coulis de tomate 420 g",
    "Biscuits sablés 200 g", "Jus de pomme 1 L", "Tofu nature 250 g", "Yaourt au lait entier x4",
    "Chocolat noir 100 g", "Moutarde à l'ancienne 200 g",
]
ALLERGENS = {
    "Flocons d'avoine": "gluten", "Semoule fine": "gluten", "Farine de blé T65": "gluten",
    "Amandes décortiquées": "fruits à coque", "Noisettes": "fruits à coque", "Coquillettes": "gluten",
    "Biscuits sablés 200 g": "gluten, lait, oeufs", "Tofu nature 250 g": "soja",
    "Yaourt au lait entier x4": "lait", "Moutarde à l'ancienne 200 g": "moutarde",
}
SUPPLIERS = [
    ("F01", "Grossiste Test Alpha", 3),
    ("F02", "Coopérative Essai Bêta", 5),
    ("F03", "Primeur Démo Gamma", 1),
    ("F04", "Moulin Exemple Delta", 7),
]
# Packaged products, by position, with a GTIN-13 that starts with zeros (spreadsheets strip them).
ZERO_GTIN_BODIES = {0: "095200000001", 1: "095200000002"}
UNMATCHED = [
    {"externalId": "999001", "name": "Article retiré de la vente", "unit": "pièce", "price": Decimal("3.20")},
    {"externalId": "", "name": "Consigne bocal", "unit": "pièce", "price": Decimal("1.00")},
]


def build_catalogue(rng: random.Random) -> list[dict]:
    specs = (
        [("bulk", n, "kg") for n in BULK]
        + [("produce", n, u) for n, u in PRODUCE]
        + [("packaged", n, "pièce") for n in PACKAGED]
    )
    out = []
    seen = {"bulk": 0, "produce": 0, "packaged": 0}
    for n, (kind, name, unit) in enumerate(specs):
        k = seen[kind]
        seen[kind] += 1
        cost = Decimal(rng.randrange(80, 900)) / 100
        p = {
            "ext": f"{n + 101:06d}",
            "name": name,
            "kind": kind,
            "unit": unit,
            "category": {"bulk": "Vrac", "produce": "Fruits et légumes", "packaged": "Épicerie"}[kind],
            "allergens": ALLERGENS.get(name, "aucun" if kind == "produce" else ""),
            "origin": "France" if kind == "produce" else "",
            "dlcKind": {"bulk": "DDM", "produce": "aucune", "packaged": "DLC" if "Yaourt" in name or "Tofu" in name else "DDM"}[kind],
            "itemCode": "" if kind == "packaged" else f"{n + 1:04d}",
            "gtin": "",
            "cost": cost,
            "price": sell_price(cost),
            "supplier": None,
        }
        if kind == "packaged":
            p["gtin"] = gtin13(ZERO_GTIN_BODIES.get(k, f"9520000{k + 10:05d}"))
        elif kind == "bulk" and k % 2 == 0:
            p["gtin"] = gtin13(f"9521000{k:05d}")
        # Some products have no supplier in the former system.
        if not (kind == "packaged" and k >= 8) and not (kind == "produce" and k >= 10):
            p["supplier"] = {"bulk": "F01" if k % 3 else "F04", "produce": "F03", "packaged": "F02"}[kind]
        out.append(p)
    return out


def supplier_name(code: str) -> str:
    return next(n for c, n, _ in SUPPLIERS if c == code)


def product_record(p: dict) -> dict:
    r = {
        "externalId": p["ext"], "name": p["name"], "category": p["category"],
        "kind": {"bulk": "vrac", "produce": "primeur", "packaged": "emballé"}[p["kind"]],
        "unit": p["unit"], "vatRate": VAT, "allergens": p["allergens"], "origin": p["origin"],
        "dlcKind": p["dlcKind"], "itemCode": p["itemCode"], "gtin": p["gtin"],
        "sellingPriceTtc": fr(p["price"]),
    }
    if p["supplier"]:
        r |= {
            "supplierExternalId": p["supplier"], "supplierName": supplier_name(p["supplier"]),
            "supplierCode": f"R{p['ext']}", "purchasePriceHt": fr(p["cost"]),
        }
        r["packSizeKg" if p["unit"] == "kg" else "packSizeUnits"] = "25" if p["kind"] == "bulk" else "10"
    return r


def reference_records(products: list[dict]) -> tuple[list[dict], int]:
    """Second suppliers (new references), then restatements of primary ones (unchanged)."""
    second = []
    for p in [x for x in products if x["kind"] == "bulk"][:8]:
        other = "F02"
        second.append({
            "productExternalId": p["ext"], "supplierExternalId": other, "supplierName": supplier_name(other),
            "supplierCode": f"B{p['ext']}", "purchasePriceHt": fr(p["cost"] + Decimal("0.10")), "packSizeKg": "10",
        })
    restated = []
    for p in [x for x in products if x["kind"] == "packaged" and x["supplier"]][2:6]:
        r = product_record(p)
        restated.append({f: r.get(f, "") for f in REFERENCE_COLS if f != "gtin"} | {"productExternalId": p["ext"]})
    return second + restated, len(restated)


def stock_records(products: list[dict], rng: random.Random) -> tuple[list[dict], list[str], dict[str, str]]:
    rows, reasons, expiries = [], [], {}
    packaged = 0
    for p in products:
        r = {"externalId": p["ext"], "gtin": p["gtin"], "name": p["name"], "unit": p["unit"], "dlcKind": p["dlcKind"]}
        r["quantity"] = (
            fr(Decimal(rng.randrange(2000, 40000)) / 1000, 3) if p["unit"] == "kg" else str(rng.randrange(4, 40))
        )
        reason = "new"
        if p["kind"] == "packaged":
            packaged += 1
            if packaged in (3, 7):  # packaged without lot and date: kept aside (invariant 9)
                reason = "to_complete"
            else:
                r["lotNumber"] = f"L{p['ext']}"
                expiry = date(2027, 1, 15) + timedelta(days=packaged * 11)
                r["expiry"] = fr_date(expiry)
                expiries[p["ext"]] = expiry.isoformat()
        rows.append(r)
        reasons.append(reason)
    return rows, reasons, expiries


def supplier_records() -> list[dict]:
    return [
        {"externalId": c, "name": n, "siret": f"000000000{i:05d}", "leadTimeDays": str(d)}
        for i, (c, n, d) in enumerate(SUPPLIERS, start=1)
    ]


# ---------------------------------------------------------------- sales truth


def open_days(first: date, last: date) -> list[date]:
    span = (last - first).days + 1
    return [d for d in (first + timedelta(days=i) for i in range(span)) if d.weekday() != 6]


def sale_line(rng: random.Random, day: date, ticket: str, article: dict, by_gtin: bool = False) -> dict:
    """`qty` is in milli-units, `total` a Decimal; `key` identifies the article in expected.json."""
    if article["unit"] == "kg":
        qty = rng.randrange(10, 250) * 10
    else:
        qty = rng.randrange(1, 4) * 1000
    total = (Decimal(qty) / 1000 * article["price"]).quantize(Decimal("0.01"), ROUND_HALF_UP)
    matched = "kind" in article
    return {
        "day": day, "ticket": ticket, "name": article["name"], "unit": article["unit"],
        "externalId": "" if by_gtin else article.get("ext", article.get("externalId", "")),
        "gtin": article.get("gtin", ""), "itemCode": article.get("itemCode", ""),
        "qty": qty, "total": total,
        "key": article["ext"] if matched else f"unmatched:{article['name']}",
    }


def build_sales(rng: random.Random, products: list[dict], first: date, last: date) -> list[dict]:
    lines: list[dict] = []
    for day in open_days(first, last):
        for t in range(1, rng.randrange(5, 10) + 1):
            ticket = f"T{day:%y%m%d}-{t:03d}"
            for _ in range(rng.randrange(1, 4)):
                roll = rng.random()
                if roll < 0.04:
                    article = UNMATCHED[rng.randrange(len(UNMATCHED))]
                else:
                    article = products[rng.randrange(len(products))]
                by_gtin = article.get("kind") == "packaged" and article["supplier"] is not None and rng.random() < 0.1
                line = sale_line(rng, day, ticket, article, by_gtin)
                lines.append(line)
                if rng.random() < 0.01:  # refund of that line, on the same day
                    lines.append(line | {"ticket": ticket + "-R", "qty": -line["qty"], "total": -line["total"]})
    return lines


def sales_record(line: dict, rng: random.Random) -> list[str]:
    values = {
        "date": f"{fr_date(line['day'])} {9 + rng.randrange(10):02d}:{rng.randrange(60):02d}",
        "ticketId": line["ticket"], "externalId": line["externalId"], "name": line["name"],
        "gtin": line["gtin"], "itemCode": line["itemCode"],
        "quantity": fr(Decimal(line["qty"]) / 1000, 3), "unit": line["unit"],
        "totalTtc": fr(line["total"]), "vatRate": VAT,
    }
    return [values[f] for f in SALES_COLS] + ["vendeur-test", rng.choice(["CB", "ESP"]), "client-test"]


def aggregate(lines: list[dict]) -> dict:
    """Totals per day and product, per month, and unmatched articles, from the accepted truth lines."""
    days: dict[str, dict] = {}
    months: dict[str, int] = {}
    unmatched: dict[str, dict] = {}
    for line in lines:
        day = line["day"].isoformat()
        unit = {"kg": "kg", "pièce": "piece"}[line["unit"]]
        amount = micros(line["total"])
        d = days.setdefault(day, {"totalTtcMicros": 0, "tickets": set(), "lines": 0, "products": {}})
        d["totalTtcMicros"] += amount
        d["lines"] += 1
        d["tickets"].add(line["ticket"])
        p = d["products"].setdefault(line["key"], {"quantity": 0, "unit": unit, "totalTtcMicros": 0})
        p["quantity"] += line["qty"]
        p["totalTtcMicros"] += amount
        months[day[:7]] = months.get(day[:7], 0) + amount
        if line["key"].startswith("unmatched:"):
            u = unmatched.setdefault(line["name"], {"unit": unit, "quantity": 0, "totalTtcMicros": 0, "lines": 0})
            u["quantity"] += line["qty"]
            u["totalTtcMicros"] += amount
            u["lines"] += 1
    for d in days.values():
        d["ticketCount"] = len(d.pop("tickets"))
    keys = sorted(days)
    return {
        "acceptedLines": len(lines),
        "period": {"from": keys[0], "to": keys[-1]},
        "totalTtcMicros": sum(months.values()),
        "months": months,
        "days": days,
        "unmatched": unmatched,
    }


def sales_file(lines: list[dict], rng: random.Random) -> tuple[bytes, int]:
    headers = [*SALES_COLS.values(), *EXCLUDED_HEADERS, *CUSTOMER_HEADERS]
    rows = [sales_record(line, rng) for line in lines]
    return csv_bytes(headers, rows, ";", "utf-8"), len(rows)


def sales_entry(sep: str, encoding: str, rows: int, issues: list[dict]) -> dict:
    return file_entry(
        SALES_COLS, sep, encoding, rows, rows, issues,
        extra_headers=[*EXCLUDED_HEADERS, *CUSTOMER_HEADERS],
        excludedColumns=EXCLUDED_HEADERS, customerDataColumns=CUSTOMER_HEADERS,
    )


# ---------------------------------------------------------------- clean and re-import sets


def catalogue_files(folder: str, suppliers: list[dict], products: list[dict], references: list[dict], stock: list[dict], bom: bool) -> tuple[dict, dict]:
    files, entries = {}, {}
    for name, cols, records, with_bom in [
        ("fournisseurs.csv", SUPPLIER_COLS, suppliers, bom),
        ("produits.csv", PRODUCT_COLS, products, False),
        ("references.csv", REFERENCE_COLS, references, False),
        ("stock.csv", STOCK_COLS, stock, False),
    ]:
        files[f"{folder}/{name}"] = csv_bytes(list(cols.values()), table(cols, records), ";", "utf-8", with_bom)
        entries[name] = file_entry(cols, ";", "utf-8", len(records), len(records), [])
    return files, entries


def clean_and_reimport(rng: random.Random) -> tuple[dict[str, bytes], dict, list[dict]]:
    products = build_catalogue(rng)
    suppliers = supplier_records()
    references, restated = reference_records(products)
    stock, stock_reasons, expiry_read = stock_records(products, rng)
    with_ref = [p for p in products if p["supplier"]]
    code_only = [p for p in products if not p["supplier"] and p["gtin"]]

    files, entries = catalogue_files("clean", suppliers, [product_record(p) for p in products], references, stock, bom=True)
    counts = empty_counts()
    counts["supplier"]["create"] = len(suppliers)
    counts["product"]["create"] = len(products)
    counts["reference"]["create"] = len(with_ref) + len(code_only) + len(references) - restated
    counts["reference"]["unchanged"] = restated
    counts["stock"]["create"] = len(stock)
    stock_truth = {r: stock_reasons.count(r) for r in ("new", "to_complete")}

    july, sept_end = date(2026, 7, 1), date(2026, 9, 30)
    sales = build_sales(rng, products, july, sept_end)
    files["clean/ventes.csv"], n = sales_file(sales, rng)
    entries["ventes.csv"] = sales_entry(";", "utf-8", n, [])
    clean = {
        "appliesTo": "empty catalogue",
        "files": entries,
        "plan": counts,
        "stockReasons": stock_truth,
        "expiryRead": expiry_read,
        "sales": aggregate(sales) | {"rejected": [], "rejectedTotalTtcMicros": 0},
    }

    # Re-import: the same export a while later.
    new_suppliers = [dict(s) for s in suppliers]
    new_suppliers[1]["leadTimeDays"] = "9"  # suppliers are never updated: unchanged, noted
    new_suppliers.append({"externalId": "F05", "name": "Ferme Modèle Epsilon", "siret": "00000000000005", "leadTimeDays": "2"})
    later = [dict(p) for p in products]
    price_up = [later[i] for i in (0, 20, 31)]
    for p in price_up:
        p["price"] += Decimal("0.20")
    renamed = [later[i] for i in (5, 33)]
    for p in renamed:
        p["name"] += " (nouvel emballage)" if p["kind"] == "packaged" else " bio"
    repriced_purchase = later[12]  # not restated in the references file
    repriced_purchase["cost"] += Decimal("0.05")
    added = {
        "ext": "000201", "name": "Graines de courge", "kind": "bulk", "unit": "kg", "category": "Vrac",
        "allergens": "", "origin": "", "dlcKind": "DDM", "itemCode": "0201", "gtin": gtin13("952100000099"),
        "cost": Decimal("6.40"), "price": sell_price(Decimal("6.40")), "supplier": "F01",
    }
    later.append(added)
    supplier_rows = [product_record(p) for p in later]
    new_refs = [dict(r) for r in references]
    for r in new_refs[:3]:
        r["purchasePriceHt"] = fr(Decimal(r["purchasePriceHt"].replace(",", ".")) + Decimal("0.15"))
    new_stock = [dict(r) for r in stock]
    new_stock[2]["quantity"] = "1,000"  # opening stock is written once: still unchanged
    new_stock.append({"externalId": "000201", "gtin": added["gtin"], "name": added["name"], "unit": "kg", "quantity": "8,000", "dlcKind": "DDM"})

    re_files, re_entries = catalogue_files("reimport", new_suppliers, supplier_rows, new_refs, new_stock, bom=False)
    files |= re_files
    counts = empty_counts()
    counts["supplier"].update(create=1, unchanged=len(suppliers))
    updated = len(price_up) + len(renamed)
    counts["product"].update(create=1, update=updated, unchanged=len(products) - updated)
    # A product row without supplier gives no reference line once its barcode is known.
    ref_updates = 3 + 1
    counts["reference"].update(create=1, update=ref_updates, unchanged=len(with_ref) + len(references) - ref_updates)
    counts["stock"].update(create=1, unchanged=len(stock))

    # Sales: September again (two days corrected) plus the first days of October.
    september = [dict(x) for x in sales if x["day"].month == 9]
    corrected = [date(2026, 9, 8), date(2026, 9, 22)]
    first = next(x for x in september if x["day"] == corrected[0] and x["qty"] > 0)
    first["qty"] += 1000
    first["total"] += Decimal("2.00")
    last_index = max(i for i, x in enumerate(september) if x["day"] == corrected[1])
    extra = sale_line(rng, corrected[1], "T260922-999", products[0])
    september.insert(last_index + 1, extra)
    october = build_sales(rng, products, date(2026, 10, 1), date(2026, 10, 10))
    again = september + october
    files["reimport/ventes.csv"], n = sales_file(again, rng)
    re_entries["ventes.csv"] = sales_entry(";", "utf-8", n, [])
    n_sept = len({x["day"] for x in september})
    merged = [x for x in sales if x["day"].month != 9] + again
    reimport = {
        "appliesTo": "after the clean set has been applied (catalogue and sales)",
        "files": re_entries,
        "plan": counts,
        "sales": aggregate(again) | {
            "rejected": [],
            "rejectedTotalTtcMicros": 0,
            "dayStatus": {"new": len({x["day"] for x in october}), "changed": len(corrected), "unchanged": n_sept - len(corrected)},
            "changedDays": [d.isoformat() for d in corrected],
        },
        "historyMonthsAfterApply": aggregate(merged)["months"],
    }
    return files, {"clean": clean, "reimport": reimport}, products


# ---------------------------------------------------------------- dirty set


def dirty_catalogue() -> tuple[dict[str, bytes], dict, dict]:
    """Each row is written by hand with the issues and plan lines it must produce."""
    counts = empty_counts()
    reasons: list[dict] = []
    files, entries = {}, {}

    def emit(name: str, cols: dict, rows: list[tuple], extra_cell: set[int] = frozenset()) -> None:
        issues, records, built = [], [], 0
        for n, (record, problems, outcome) in enumerate(rows):
            line = n + 2
            issues += [issue(cols, line, *p) for p in problems]
            cells = table(cols, [record])[0]
            if n in extra_cell:
                cells.append("en trop")
            records.append(cells)
            if name != "stock.csv" or record.get("quantity"):
                built += 1
            for entity, action, reason in outcome:
                counts[entity][action] += 1
                reasons.append({"file": name, "line": line, "entity": entity, "action": action, "reason": reason})
        files[f"dirty/{name}"] = csv_bytes(list(cols.values()), records, "\t", "cp1252")
        entries[name] = file_entry(cols, "\t", "cp1252", len(rows), built, issues)

    def supplier(code, name, siret="00000000000011", delay="3"):
        return {"externalId": code, "name": name, "siret": siret, "leadTimeDays": delay}

    made = [("supplier", "create", "new")]
    first = supplier("F01", "Épicerie Test Œillet")
    emit("fournisseurs.csv", SUPPLIER_COLS, [
        (first, [], made),
        (supplier("F02", "Coopérative Essai Bêta", siret="123"), [("siret", "invalid_siret", "warning")], made),
        (supplier("F03", "Primeur Démo Gamma", delay="3 j"), [("leadTimeDays", "invalid_number", "warning")], made),
        (supplier("F04", ""), [("name", "missing_value", "error")], [("supplier", "rejected", "invalid_row")]),
        (dict(first), [], [("supplier", "conflict", "duplicate_in_file")]),
        (supplier("F05", "Fournisseur “Test” – Échantillon"), [], made),
    ])

    def product(ext, name, **kw):
        base = {"externalId": ext, "name": name, "category": "Épicerie", "kind": "vrac", "unit": "kg",
                "vatRate": "5,5", "sellingPriceTtc": "4,50", "dlcKind": "DDM"}
        return base | kw

    def packaged(ext, name, **kw):
        return product(ext, name, kind="emballé", unit="pièce", **kw)

    named = {"supplierExternalId": "F01", "supplierName": "Épicerie Test Œillet", "purchasePriceHt": "1,80"}
    ok = [("product", "create", "new")]
    ok_ref = ok + [("reference", "create", "new")]
    bad_row = [("product", "rejected", "invalid_row")]
    valid = gtin13("952200000001")
    wrong = valid[:-1] + str((int(valid[-1]) + 1) % 10)
    two_zeros = gtin13("009520000003")
    one_zero = gtin13("095220000004")
    a = product("D001", "Lentilles d'essai", gtin=valid, itemCode="0901", **named)
    emit("produits.csv", PRODUCT_COLS, [
        (a, [], ok_ref),
        (product("D002", "Pois d'essai", gtin=wrong, **named), [("gtin", "invalid_gtin", "warning")], ok_ref),
        (product("D003", "Riz d'essai", gtin="9,52200E+12"), [("gtin", "scientific_notation", "warning")], ok),
        (product("1,00104E+5", "Semoule d'essai"), [("externalId", "scientific_notation", "error")], bad_row),
        (packaged("D005", "Sirop d'essai", gtin=two_zeros.lstrip("0")), [("gtin", "invalid_gtin", "warning")], ok),
        (packaged("D006", "Compote d'essai", gtin=one_zero[1:]), [], ok_ref),
        (dict(a), [], [("product", "conflict", "duplicate_in_file")]),
        (product("D008", "Orge d'essai", vatRate="cinq"), [("vatRate", "invalid_vat", "error")], bad_row),
        (product("D009", "Vinaigre d'essai", unit="litre"), [("unit", "unsupported_unit", "error")], bad_row),
        (product("D010", "Millet d'essai", sellingPriceTtc="3,999"), [("sellingPriceTtc", "price_not_cents", "warning")], ok),
        (packaged("D011", "Pâte à tartiner d'essai", sellingPriceTtc="-2,00"), [("sellingPriceTtc", "negative_value", "warning")], ok),
        (packaged("D012", "Galettes d'essai", itemCode="12A"), [("itemCode", "invalid_item_code", "warning")], ok),
        (product("D013", "Épeautre d'essai", kind="autre"), [("kind", "unknown_value", "warning")], ok),
        (product("D014", "Maïs d'essai"), [(None, "extra_cells", "error")], bad_row),
        (product("D015", "Café d'essai « crème »", sellingPriceTtc="1 234,50 €", vatRate="0,055", itemCode="42"), [], ok),
        (product("D016", ""), [], [("product", "rejected", "missing_name")]),
    ], extra_cell={13})

    second = {"productExternalId": "D001", "supplierExternalId": "F02", "supplierName": "Coopérative Essai Bêta",
              "supplierCode": "X-1", "purchasePriceHt": "1.234,56", "packSizeKg": "12,5"}
    emit("references.csv", REFERENCE_COLS, [
        (second, [], [("reference", "create", "new")]),
        (dict(second), [], [("reference", "unchanged", "identical")]),
        (second | {"productExternalId": "D010", "supplierCode": "X-2", "gtin": wrong}, [("gtin", "invalid_gtin", "warning")], [("reference", "create", "new")]),
        (second | {"productExternalId": "D404", "supplierCode": "X-3"}, [], [("reference", "rejected", "product_not_found")]),
        (second | {"productExternalId": "D002", "supplierCode": "3,01762E+12"}, [("supplierCode", "scientific_notation", "error")], [("reference", "rejected", "invalid_row")]),
        (second | {"productExternalId": "D008", "supplierCode": "X-5"}, [], [("reference", "conflict", "dependency")]),
    ])

    def stock(ext, qty, unit="kg", **kw):
        return {"externalId": ext, "quantity": qty, "unit": unit, **kw}

    lot = {"lotNumber": "LOT-7"}
    new = [("stock", "create", "new")]
    duplicate = [("stock", "conflict", "duplicate_in_file")]
    todo = [("stock", "create", "to_complete")]

    def refused(reason):
        return [("stock", "rejected", reason)]

    emit("stock.csv", STOCK_COLS, [
        (stock("D001", "12,500"), [], new),
        (stock("D001", "12,500"), [], duplicate),  # identical to line 2
        (stock("D002", "-3"), [], refused("negative_stock")),
        (stock("D003", "0"), [], refused("zero_stock")),
        (stock("D010", "12,3456"), [("quantity", "too_many_decimals", "error")], refused("invalid_row")),
        (stock("D006", "6", "pièce", expiry="31/02/2027", **lot), [("expiry", "invalid_date", "warning")], todo),
        (stock("D011", "6", "pièce", expiry="04/23/2027", **lot), [("expiry", "invalid_date", "warning")], todo),
        # Line 8 shows this file has month-first dates: 03/04 reads both ways.
        (stock("D012", "6", "pièce", expiry="03/04/2027", **lot), [("expiry", "ambiguous_date", "warning")], todo),
        (stock("D404", "2"), [], refused("product_not_found")),
        (stock("", "2", gtin="9,52200E+12", name="Inconnu"), [("gtin", "scientific_notation", "warning")], refused("product_not_found")),
        (stock("D015", "2", "pièce"), [], refused("unit_mismatch")),
        (stock("D013", ""), [], []),
        (stock("D013", "1.234,5"), [], new),
        (stock("D008", "2"), [], [("stock", "conflict", "dependency")]),
        # Lines 16 to 19: one product, lines that differ by lot, then date, then quantity.
        (stock("D005", "4", "pièce", lotNumber="A1", expiry="23/04/2027"), [], new),
        (stock("D005", "4", "pièce", lotNumber="A2", expiry="23/04/2027"), [], new),
        (stock("D005", "4", "pièce", lotNumber="A2", expiry="24/04/2027"), [], new),
        (stock("D005", "5", "pièce", lotNumber="A2", expiry="24/04/2027"), [], new),
        (stock("D005", "5", "pièce", lotNumber="A2", expiry="24/04/2027"), [], duplicate),
        (stock("D001", "12,5"), [], duplicate),  # line 2, the same quantity written differently
        (stock("D001", "12,500", lotNumber="B"), [], new),
        # Bulk: the lot is recorded without the unreadable date.
        (stock("D015", "2", lotNumber="M1", expiry="05/06/2027"), [("expiry", "ambiguous_date", "warning")], new),
        (stock("D010", "1", expiry="06/06/2027"), [], new),  # day equals month
        (stock("D010", "1", expiry="2027-04-03"), [], new),  # ISO
    ])
    # Recorded lines: (article, quantity in grams or milli-units, lot, expiry read).
    opening = {
        2: ("D001", 12500, None, None),
        7: ("D006", 6000, "LOT-7", None),
        8: ("D011", 6000, "LOT-7", None),
        9: ("D012", 6000, "LOT-7", None),
        14: ("D013", 1234500, None, None),
        16: ("D005", 4000, "A1", "2027-04-23"),
        17: ("D005", 4000, "A2", "2027-04-23"),
        18: ("D005", 4000, "A2", "2027-04-24"),
        19: ("D005", 5000, "A2", "2027-04-24"),
        22: ("D001", 12500, "B", None),
        23: ("D015", 2000, "M1", None),
        24: ("D010", 1000, None, "2027-06-06"),
        25: ("D010", 1000, None, "2027-04-03"),
    }
    lots = [
        {"line": n, "externalId": a, "quantity": q, "lotNumber": lot, "expiry": expiry}
        for n, (a, q, lot, expiry) in sorted(opening.items())
    ]
    quantities: dict[str, list[int]] = {}
    for x in lots:
        quantities.setdefault(x["externalId"], []).append(x["quantity"])
    # The person records the repeated line 3 anyway.
    resolved = {e: dict(a) for e, a in counts.items()}
    resolved["stock"]["create"] += 1
    resolved["stock"]["conflict"] -= 1
    catalogue = {
        "appliesTo": "empty catalogue, the four files in one import",
        "files": entries,
        "plan": counts,
        "planLines": reasons,
        "openingLots": lots,
        "openingQuantities": quantities,
        "resolutionCases": [
            {
                "resolutions": [{"entity": "stock", "file": "stock.csv", "line": 3, "action": "create"}],
                "plan": resolved,
                "openingQuantities": quantities | {"D001": [12500, 12500, 12500]},
            }
        ],
    }
    return files, catalogue, {}


def lost_zeros(products: list[dict]) -> tuple[bytes, dict]:
    """The clean product file re-saved by a spreadsheet: leading zeros of ids and item codes gone."""
    packaged = [p for p in products if p["kind"] == "packaged" and p["supplier"]][2:5]
    bulk = [p for p in products if p["kind"] == "bulk" and not p["gtin"]][:3]
    records, lines = [], []
    for n, p in enumerate(packaged + bulk):
        r = product_record(p)
        r["externalId"] = r["externalId"].lstrip("0")
        r["itemCode"] = r["itemCode"].lstrip("0")
        records.append(r)
        reason = "external_ref_mismatch" if p["gtin"] else "name_match"
        lines.append({"line": n + 2, "entity": "product", "action": "conflict", "reason": reason, "candidate": p["ext"]})
    counts = empty_counts()
    counts["product"]["conflict"] = len(records)
    data = csv_bytes(list(PRODUCT_COLS.values()), table(PRODUCT_COLS, records), "\t", "cp1252")
    return data, {
        "appliesTo": "after the clean catalogue has been applied",
        "files": {"produits_zeros_perdus.csv": file_entry(PRODUCT_COLS, "\t", "cp1252", len(records), len(records), [])},
        "plan": counts,
        "planLines": lines,
    }


def dirty_sales(products: list[dict]) -> tuple[bytes, dict]:
    by_ext = {p["ext"]: p for p in products}
    bulk, other = by_ext["000101"], by_ext["000103"]
    zero_gtin = next(p for p in products if p["gtin"].startswith("095"))
    records, accepted, rejected, issues = [], [], [], []

    def row(when: str, ticket: str, article: dict | None, qty: str, total: str, *, day=None, milli=None,
            amount=None, problems=(), values=None, key=None, extra=False) -> None:
        line = len(records) + 2
        v = {"date": when, "ticketId": ticket, "quantity": qty, "totalTtc": total, "vatRate": VAT}
        if article:
            v |= {"externalId": article["ext"], "name": article["name"], "unit": article["unit"],
                  "gtin": article["gtin"], "itemCode": article["itemCode"]}
        v |= values or {}
        cells = [str(v.get(f, "")) for f in SALES_COLS] + ["vendeur-test", "CB", "client-test"]
        if extra:
            cells.append("en trop")
        records.append(cells)
        found = [issue(SALES_COLS, line, *p) for p in problems]
        issues.extend(found)
        money = None if amount is None else Decimal(amount)
        if day is None:
            rejected.append({
                "line": line,
                "codes": sorted(p[1] for p in problems if p[2] == "error"),
                "totalTtcMicros": None if money is None else micros(money),
            })
        else:
            unit = v.get("unit") or "pièce"
            accepted.append({"day": date.fromisoformat(day), "ticket": ticket, "name": v.get("name", ""),
                             "unit": unit, "qty": milli, "total": money, "key": key or article["ext"]})

    def good(when, ticket, day, article=bulk, **kw):
        row(when, ticket, article, "0,500", "2,50", day=day, milli=500, amount="2.50", **kw)

    good("23/09/2026 10:15", "T1", "2026-09-23")
    good("23/09/2026 10:15", "T1", "2026-09-23")  # identical ticket line: two sales, kept
    good("09/09/2026 11:00", "T2", "2026-09-09")  # day equals month: not ambiguous
    good("2026-09-15", "T3", "2026-09-15")
    good("2026-09-15T22:30:00Z", "T4", "2026-09-16")  # 00:30 in Paris
    good("2026-09-30T23:30:00+00:00", "T5", "2026-10-01")
    row("09/23/2026 09:00", "T6", bulk, "0,500", "2,50", amount="2.50", problems=[("date", "invalid_date", "error")])
    row("03/09/2026 09:00", "T7", bulk, "0,500", "2,50", amount="2.50", problems=[("date", "ambiguous_date", "error")])
    row("31/09/2026", "T8", bulk, "0,500", "2,50", amount="2.50", problems=[("date", "invalid_date", "error")])
    row("24/09/2026", "T9", bulk, "1,500", "1 234,50 €", day="2026-09-24", milli=1500, amount="1234.50")
    row("24/09/2026", "T10", bulk, "-0,500", "-2,50", day="2026-09-24", milli=-500, amount="-2.50")  # refund
    row("24/09/2026", "T11", bulk, "0,500", "", problems=[("totalTtc", "missing_value", "error")])
    row("24/09/2026", "T12", bulk, "beaucoup", "2,50", amount="2.50", problems=[("quantity", "invalid_number", "error")])
    good("25/09/2026", "T13", "2026-09-25", other, values={"gtin": "9,52100E+12"}, problems=[("gtin", "scientific_notation", "warning")])
    wrong = bulk["gtin"][:-1] + str((int(bulk["gtin"][-1]) + 1) % 10)
    good("25/09/2026", "T14", "2026-09-25", values={"gtin": wrong}, problems=[("gtin", "invalid_gtin", "warning")])
    row("25/09/2026", "T15", bulk, "0,500", "2,50", amount="2.50", values={"externalId": "1,00101E+5"},
        problems=[("externalId", "scientific_notation", "error")])
    row("26/09/2026", "T16", zero_gtin, "2", "7,00", day="2026-09-26", milli=2000, amount="7.00",
        values={"externalId": "", "gtin": zero_gtin["gtin"][1:]})  # lost zero: still the same code
    row("26/09/2026", "T17", None, "1", "3,00", day="2026-09-26", milli=1000, amount="3.00", key="unmatched:Sac kraft d'essai",
        values={"name": "Sac kraft d'essai", "unit": "pièce"})
    row("26/09/2026", "T18", bulk, "0,500", "2,50", amount="2.50", extra=True, problems=[(None, "extra_cells", "error")])
    row("26/09/2026", "T19", None, "1", "3,00", amount="3.00", problems=[("name", "missing_value", "error")])

    headers = [*SALES_COLS.values(), *EXCLUDED_HEADERS, *CUSTOMER_HEADERS]
    data = csv_bytes(headers, records, "\t", "cp1252")
    truth = aggregate(accepted) | {
        "rejected": rejected,
        "rejectedTotalTtcMicros": sum(r["totalTtcMicros"] or 0 for r in rejected),
    }
    return data, {
        "appliesTo": "after the clean catalogue has been applied, on a history without these days",
        "files": {"ventes.csv": sales_entry("\t", "cp1252", len(records), issues)},
        "sales": truth,
    }


# ---------------------------------------------------------------- assembly


def build(seed: int = SEED) -> dict[str, bytes]:
    """All files of ``fixtures/import/``, by relative path."""
    rng = random.Random(seed)
    files, sets, products = clean_and_reimport(rng)
    dirty_files, dirty, _ = dirty_catalogue()
    files |= dirty_files
    files["dirty/ventes.csv"], sales = dirty_sales(products)
    files["dirty/produits_zeros_perdus.csv"], zeros = lost_zeros(products)
    sets |= {"dirty": dirty, "dirtySales": sales, "lostZeros": zeros}
    expected = {
        "seed": seed,
        "source": SOURCE,
        "synthetic": True,
        "units": {"money": "integer micro-euros", "quantity": "integer grams or milli-units"},
        "sets": sets,
    }
    files["expected.json"] = (json.dumps(expected, ensure_ascii=False, indent=1, sort_keys=True) + "\n").encode("utf-8")
    return files


def write(out: Path = DEFAULT_OUT, seed: int = SEED) -> list[Path]:
    paths = []
    for name, data in sorted(build(seed).items()):
        path = out / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        paths.append(path)
    return paths


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--seed", type=int, default=SEED)
    args = ap.parse_args()
    for path in write(args.out, args.seed):
        print(f"{path.stat().st_size:>8}  {path}")


if __name__ == "__main__":
    main()
