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
