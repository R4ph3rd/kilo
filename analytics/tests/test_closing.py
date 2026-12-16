import json
from pathlib import Path

from kilo_analytics import closing_vectors as cv
from kilo_analytics.ticket import z_report

FIX = Path(cv.__file__).resolve().parents[2] / "fixtures"


def _load():
    return json.loads((FIX / "closing_vectors.json").read_text(encoding="utf-8"))


def test_committed_matches_oracle_and_regeneration_is_byte_identical(tmp_path, monkeypatch):
    monkeypatch.setattr(cv, "FIXTURES", FIX)  # source data from the committed sales_day.json
    data = cv.closing_vectors()
    assert _load() == data
    out = tmp_path / "c.json"
    cv._dump(out, data)
    assert out.read_bytes() == (FIX / "closing_vectors.json").read_bytes()


def test_cases_have_id_kind_rationale_and_unique_ids():
    cases = _load()
    assert len(cases) >= 20
    assert len({c["id"] for c in cases}) == len(cases)
    for c in cases:
        assert set(c) == {"id", "kind", "inputs", "expected", "rationale"} and c["rationale"]
    kinds = {c["kind"] for c in cases}
    assert kinds == {"grand_totals", "month_closure", "year_closure", "late_z"}


def test_money_is_integer_everywhere():
    def walk(x):
        if isinstance(x, float):
            raise AssertionError("float found")
        if isinstance(x, dict):
            for v in x.values():
                walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)
    walk(_load())


def test_full_day_matches_sales_day_expected_z():
    sd = json.loads((FIX / "sales_day.json").read_text(encoding="utf-8"))
    tickets = [cv._compact_ticket(t, t["number"]) for t in sd["tickets"]]
    refunds = [{"method": r["method"], "amountMicros": r["amountMicros"], "vat": r["vat"]} for r in sd["refunds"]]
    t = cv.totals(tickets, refunds)
    z = sd["expectedZ"]
    for k_ours, k_z in (("salesTotalMicros", "salesTotalMicros"), ("refundsTotalMicros", "refundsTotalMicros"),
                        ("netTotalMicros", "netTotalMicros"), ("byVat", "byVat"), ("byVatSales", "byVatSales"),
                        ("byVatRefunds", "byVatRefunds"), ("byMethod", "byMethod")):
        assert t[k_ours] == z[k_z]


def test_month_totals_equal_sum_of_day_z_and_plain_sums():
    for c in _load():
        if c["kind"] != "month_closure" or "error" in c["expected"]:
            continue
        period = c["inputs"]["closure"]["period"]
        days = [d for d in c["inputs"]["days"] if d["businessDate"].startswith(period)]
        e = c["expected"]
        assert e["dayCount"] == len(days)
        assert e["ticketCount"] == sum(len(d["tickets"]) for d in days)
        assert e["refundCount"] == sum(len(d["refunds"]) for d in days)
        assert e["salesTotalMicros"] == sum(t["totalMicros"] for d in days for t in d["tickets"])
        assert e["refundsTotalMicros"] == sum(r["amountMicros"] for d in days for r in d["refunds"])
        assert e["netTotalMicros"] == e["salesTotalMicros"] - e["refundsTotalMicros"]
        assert sum(r["ttcMicros"] for r in e["byVat"]) == e["netTotalMicros"]
        assert sum(m["netMicros"] for m in e["byMethod"]) == e["netTotalMicros"]
        for r in e["byVat"]:
            assert r["baseHtMicros"] + r["vatMicros"] == r["ttcMicros"]


def test_day_totals_agree_with_ticket_z_report():
    c = next(c for c in _load() if c["id"] == "month-all-rates-all-methods")
    for d in c["inputs"]["days"]:
        z = z_report(0, [{"payments": t["payments"], "cancelledLineIndexes": [], "expected": t} for t in d["tickets"]], d["refunds"])
        t = cv.totals(d["tickets"], d["refunds"])
        for k in ("byVat", "byVatSales", "byVatRefunds", "byMethod", "netTotalMicros"):
            assert z[k] == t[k]


def test_year_equals_sum_of_months_and_grand_totals_are_cumulative():
    y = next(c for c in _load() if c["id"] == "year-2026-full")["expected"]
    assert len(y["months"]) == 12
    assert sum(m["salesTotalMicros"] for m in y["months"]) == y["salesTotalMicros"]
    assert sum(m["refundsTotalMicros"] for m in y["months"]) == y["refundsTotalMicros"]
    assert sum(m["ticketCount"] for m in y["months"]) == y["ticketCount"] == 276
    for c in _load():
        if c["kind"] != "grand_totals":
            continue
        g = dict(c["inputs"]["priorGrandTotals"])
        for d, z in zip(c["inputs"]["days"], c["expected"]["zs"]):
            g["salesMicros"] += sum(t["totalMicros"] for t in d["tickets"])
            g["refundsMicros"] += sum(r["amountMicros"] for r in d["refunds"])
            g["netMicros"] = g["salesMicros"] - g["refundsMicros"]
            assert z["grandTotals"] == g


def test_grand_totals_never_reset_across_closures():
    by = {c["id"]: c["expected"] for c in _load()}
    assert by["month-2026-11-continues-grand"]["grandTotals"]["salesMicros"] == 2 * by["month-2026-10-with-late-z"]["grandTotals"]["salesMicros"]
    assert by["month-2027-01-continues-after-year"]["grandTotals"]["netMicros"] == 2 * by["year-2026-full"]["grandTotals"]["netMicros"]
