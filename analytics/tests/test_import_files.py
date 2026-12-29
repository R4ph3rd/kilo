import csv
import io
import json
from decimal import Decimal

from kilo_analytics import import_files as imp

FILES = imp.build()
EXPECTED = json.loads(FILES["expected.json"])


def read(name, encoding="utf-8-sig", delimiter=";"):
    return list(csv.reader(io.StringIO(FILES[name].decode(encoding)), delimiter=delimiter))


def test_committed_files_are_the_generated_bytes():
    committed = {
        p.relative_to(imp.DEFAULT_OUT).as_posix(): p.read_bytes()
        for p in imp.DEFAULT_OUT.rglob("*")
        if p.is_file() and p.name != ".gitattributes"
    }
    assert committed == FILES
    assert imp.build() == FILES


def test_small():
    assert sum(len(b) for b in FILES.values()) < 1_000_000


def test_check_digit_known_value():
    assert imp.gtin13("301762042200") == "3017620422003"


def test_monthly_totals_match_a_plain_read_of_the_csv():
    for folder in ("clean", "reimport"):
        header, *rows = read(f"{folder}/ventes.csv")
        day, total = header.index("Date vente"), header.index("Total TTC")
        months = {}
        for r in rows:
            key = f"{r[day][6:10]}-{r[day][3:5]}"
            months[key] = months.get(key, 0) + int(Decimal(r[total].replace(",", ".")) * 1_000_000)
        assert months == EXPECTED["sets"][folder]["sales"]["months"]


def test_daily_product_totals_add_up():
    for name in ("clean", "reimport", "dirtySales"):
        sales = EXPECTED["sets"][name]["sales"]
        for d in sales["days"].values():
            assert d["totalTtcMicros"] == sum(p["totalTtcMicros"] for p in d["products"].values())
        assert sales["totalTtcMicros"] == sum(sales["months"].values())
        assert sales["totalTtcMicros"] == sum(d["totalTtcMicros"] for d in sales["days"].values())


def test_sample_sizes():
    clean = EXPECTED["sets"]["clean"]
    assert clean["plan"]["product"]["create"] == 40
    assert clean["sales"]["acceptedLines"] > 1000
    assert clean["stockReasons"]["to_complete"] == 2
    assert len(clean["sales"]["unmatched"]) == 2
    header, *rows = read("clean/ventes.csv")
    assert any(r[header.index("Quantité")].startswith("-") for r in rows)  # refunds


def test_dirty_files_are_windows_1252_with_tabs():
    for name, data in FILES.items():
        if name.startswith("dirty/"):
            try:
                data.decode("utf-8")
            except UnicodeDecodeError:
                pass
            else:
                raise AssertionError(f"{name} is valid UTF-8")
            assert b"\t" in data.split(b"\r\n")[0]


def test_dirty_cases_are_present():
    codes = {
        i["code"]
        for s in EXPECTED["sets"].values()
        for f in s["files"].values()
        for i in f["issues"]
    }
    assert {"invalid_gtin", "scientific_notation", "ambiguous_date", "extra_cells", "invalid_vat"} <= codes
    reasons = {line["reason"] for line in EXPECTED["sets"]["dirty"]["planLines"]}
    assert {"duplicate_in_file", "negative_stock", "dependency", "to_complete"} <= reasons


def dirty_stock():
    header, *rows = read("dirty/stock.csv", "cp1252", "\t")
    return [(n + 2, dict(zip(header, r))) for n, r in enumerate(rows)]


def day_month(text):
    parts = text.split("/")
    return (int(parts[0]), int(parts[1])) if len(parts) == 3 else None


def plan_lines(reason):
    plan = EXPECTED["sets"]["dirty"]["planLines"]
    return {x["line"] for x in plan if x["file"] == "stock.csv" and x["reason"] == reason}


def test_identical_stock_lines_are_the_only_duplicates():
    seen, repeated = set(), set()
    for line, r in dirty_stock():
        quantity = r["Stock actuel"].replace(".", "").replace(",", ".")
        if not quantity or not r["Code article"]:
            continue
        key = (r["Code article"], r["Unité"], Decimal(quantity), r["Numéro de lot"], r["DLC"])
        if key in seen:
            repeated.add(line)
        seen.add(key)
    assert repeated == plan_lines("duplicate_in_file") == {3, 20, 21}
    lots = EXPECTED["sets"]["dirty"]["openingLots"]
    assert {x["lotNumber"] for x in lots if x["externalId"] == "D005"} == {"A1", "A2"}


def test_ambiguous_stock_expiry_only_with_month_first_evidence():
    rows = dirty_stock()
    pairs = {line: day_month(r["DLC"]) for line, r in rows if day_month(r["DLC"])}
    assert any(a <= 12 < b for a, b in pairs.values())
    both_ways = {line for line, (a, b) in pairs.items() if a <= 12 and b <= 12 and a != b}
    issues = EXPECTED["sets"]["dirty"]["files"]["stock.csv"]["issues"]
    assert both_ways == {i["line"] for i in issues if i["code"] == "ambiguous_date"} == {9, 23}
    lots = {x["line"]: x for x in EXPECTED["sets"]["dirty"]["openingLots"]}
    assert lots[9]["expiry"] is None and 9 in plan_lines("to_complete")
    assert lots[23]["expiry"] is None and 23 in plan_lines("new")


def test_day_first_stock_file_is_read_as_french():
    header, *rows = read("clean/stock.csv")
    dates = {r[0]: r[header.index("DLC")] for r in rows if r[header.index("DLC")]}
    pairs = [day_month(d) for d in dates.values()]
    assert all(b <= 12 for _, b in pairs)
    assert any(a <= 12 and a != b for a, b in pairs)  # would be ambiguous in a mixed file
    assert EXPECTED["sets"]["clean"]["expiryRead"] == {k: f"{d[6:]}-{d[3:5]}-{d[:2]}" for k, d in dates.items()}
