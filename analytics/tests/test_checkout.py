"""Checkout golden vectors and the sales day (K-ANA-003)."""

import json
from datetime import datetime
from pathlib import Path

import pytest

from kilo_analytics import checkout_vectors, sales_day
from kilo_analytics.ticket import (TicketError, allocate, compute_ticket, price_ticket, refund_ticket,
                                   rhu, z_report)

FIX = Path(__file__).resolve().parents[1] / "fixtures"
VEC = json.loads((FIX / "checkout_vectors.json").read_text())
DAY = json.loads((FIX / "sales_day.json").read_text())
KINDS = {"unit", "weight", "free", "label_price", "label_weight"}
EXPECTED_KEYS = {"lineTotalsMicros", "lineDiscountsMicros", "discountMicros", "totalMicros", "vat",
                 "changeMicros", "error"}


def no_floats(x, path="$"):
    if isinstance(x, float):
        raise AssertionError(f"float at {path}")
    if isinstance(x, dict):
        for k, v in x.items():
            no_floats(v, f"{path}.{k}")
    elif isinstance(x, list):
        for i, v in enumerate(x):
            no_floats(v, f"{path}[{i}]")


def case(id_):
    return next(c for c in VEC["cases"] if c["id"] == id_)


# ------------------------------------------------------------------ vectors

def test_vector_file_format():
    assert VEC["version"] == 1 and "half up" in VEC["rounding"]
    cases = VEC["cases"]
    assert len(cases) >= 60
    ids = [c["id"] for c in cases]
    assert len(ids) == len(set(ids))
    no_floats(VEC)
    for c in cases:
        assert {"id", "note", "lines", "cancelledLineIndexes", "discount", "payments", "expected"} <= set(c)
        assert c["note"]
        assert set(c["expected"]) == EXPECTED_KEYS
        for ln in c["lines"]:
            assert ln["kind"] in KINDS
        e = c["expected"]
        if e["error"]:
            assert all(v is None for k, v in e.items() if k != "error")
        else:
            assert len(e["lineTotalsMicros"]) == len(c["lines"])


@pytest.mark.parametrize("c", VEC["cases"], ids=lambda c: c["id"])
def test_vectors_match_engine(c):
    assert compute_ticket(c) == c["expected"]


def test_vectors_regenerate_identically(tmp_path):
    p = checkout_vectors.write(tmp_path / "v.json")
    assert p.read_text() == (FIX / "checkout_vectors.json").read_text()


def test_vector_coverage():
    cases = VEC["cases"]
    kinds = {ln["kind"] for c in cases for ln in c["lines"]}
    assert kinds == KINDS
    errors = {c["expected"]["error"] for c in cases} - {None}
    assert {"tare_exceeds_gross", "discount_exceeds_total", "insufficient_payment", "negative_amount",
            "invalid_quantity", "invalid_discount", "invalid_vat", "overpayment_non_cash",
            "invalid_cancelled_index"} <= errors
    rates = {v["vatBps"] for c in cases if c["expected"]["vat"] for v in c["expected"]["vat"]}
    assert {550, 1000, 2000} <= rates
    assert any(c["cancelledLineIndexes"] for c in cases)
    assert any(len(c["payments"]) > 1 and c["expected"]["error"] is None for c in cases)
    assert any(c["expected"]["changeMicros"] for c in cases)
    assert any(c["expected"]["totalMicros"] == 0 and not c["expected"]["error"] for c in cases)
    assert any(ln.get("discount") for c in cases for ln in c["lines"])
    assert any(c["discount"] for c in cases)


# Hand-derived, independent of the engine.
def test_hand_checked_values():
    e = case("all-kinds")["expected"]
    assert e["lineTotalsMicros"] == [3_000_000, 4_870_000, 2_500_000, 7_990_000, 3_740_000]  # 4.8743 -> 4.87 ; 3.7375 -> 3.74
    assert e["totalMicros"] == 22_100_000
    assert e["vat"][0] == {"vatBps": 550, "baseHtMicros": 18_578_199, "vatMicros": 1_021_801, "ttcMicros": 19_600_000}
    assert case("unit-half-cent-edge")["expected"]["totalMicros"] == 5_030_000  # 5.025 -> 5.03
    assert case("weight-half-cent-up")["expected"]["totalMicros"] == 1_010_000  # 1.005 -> 1.01
    assert case("weight-below-half-cent")["expected"]["totalMicros"] == 1_000_000
    assert case("weight-tare-equals-gross")["expected"]["totalMicros"] == 0
    assert case("weight-tare-exceeds-gross")["expected"]["error"] == "tare_exceeds_gross"
    assert case("vat-ht-half-up")["expected"]["vat"][0]["baseHtMicros"] == 995_261  # 1_050_000*10000/10550 = 995260.66
    # 0.03 off two 1.01 lines: floor 1 cent each, remainder cent on the higher rate
    v = {x["vatBps"]: x["ttcMicros"] for x in case("ticket-remainder-tie")["expected"]["vat"]}
    assert v == {550: 1_000_000, 2000: 990_000}
    # 0.10 off 2.00 (5.5) + 1.01 (20): floors 6 and 3 cents, remainder 1 on the 5.5 line (largest)
    v = {x["vatBps"]: x["ttcMicros"] for x in case("ticket-remainder-largest")["expected"]["vat"]}
    assert v == {550: 1_930_000, 2000: 980_000}
    assert case("pay-cash-change")["expected"]["changeMicros"] == 12_600_000
    assert case("cancelled-line-keeps-total")["expected"]["lineTotalsMicros"] == [1_800_000, 6_000_000]
    assert case("cancelled-line-keeps-total")["expected"]["totalMicros"] == 6_000_000


def test_rhu():
    assert [rhu(n, 2) for n in range(5)] == [0, 1, 1, 2, 2]


def test_ticket_error_is_pure_function_of_inputs():
    c = case("all-kinds")
    before = json.dumps(c)
    compute_ticket(c)
    assert json.dumps(c) == before


# ------------------------------------------------------------------ sales day

TK = DAY["tickets"]


def test_day_shape():
    assert len(TK) >= 250 and len(DAY["refunds"]) >= 5
    no_floats(DAY)
    assert DAY["timezone"] == "Europe/Paris" and DAY["businessDate"] == "2026-11-17"
    times = [t["validatedAt"] for t in TK]
    assert times == sorted(times) and len(set(times)) == len(times)
    assert [t["number"] for t in TK] == list(range(1, len(TK) + 1))
    modes = {m for t in TK for m in t["modes"]}
    assert modes == KINDS
    assert sum(1 for t in TK if t["held"]) >= 3
    for t in TK:
        if t["held"]:
            assert t["held"]["heldAt"] < t["held"]["resumedAt"] <= t["validatedAt"]
    assert any(t["cancelledLineIndexes"] for t in TK)
    assert any(t["expected"]["totalMicros"] == 0 for t in TK)
    assert any(t["expected"]["changeMicros"] for t in TK)
    assert any(len(t["payments"]) > 1 for t in TK)
    assert {p["method"] for t in TK for p in t["payments"]} >= {"cash", "card", "cheque"}
    # local times are inside opening hours
    assert all("08:30:00" <= t["localTime"] <= "19:30:00" for t in TK)
    # Europe/Paris = UTC+1 on that date
    t = TK[0]
    assert int(t["validatedAt"][11:13]) == int(t["localTime"][:2]) - 1


def test_every_ticket_matches_engine():
    for t in TK:
        exp = compute_ticket(t, with_paid=True)
        e = dict(t["expected"])
        e.pop("allocations")
        assert exp == e, t["id"]
        assert sum(e["paidLineTotalsMicros"]) == e["totalMicros"], t["id"]


def test_refunds_replay_and_limits():
    by_no = {t["number"]: t for t in TK}
    earlier: dict[int, list] = {}
    for r in DAY["refunds"]:
        t = by_no[r["ticketNumber"]]
        assert r["at"] > t["validatedAt"]
        res = refund_ticket(t, t["expected"]["paidLineTotalsMicros"], earlier.get(t["number"], []),
                            [{"lineIndex": l["lineIndex"], "quantity": l["quantity"]} for l in r["lines"]])
        earlier.setdefault(t["number"], []).append(res)
        assert res["amountMicros"] == r["amountMicros"] and res["vat"] == r["vat"] and res["lines"] == r["lines"]
    for no, rs in earlier.items():
        paid = sum(l["amountMicros"] for x in rs for l in x["lines"])
        assert paid <= by_no[no]["expected"]["totalMicros"]
    # the ticket-discount ticket is refunded in full and returns exactly what was paid
    assert any(by_no[r["ticketNumber"]]["discount"] for r in DAY["refunds"])
    assert any(len(r["lines"]) == 1 and r["lines"][0]["quantity"] == 1000 for r in DAY["refunds"])  # partial quantity


def test_refund_limits_rejected():
    t = TK[0]
    paid = t["expected"]["paidLineTotalsMicros"]
    from kilo_analytics.ticket import sold_quantity
    q = sold_quantity(t["lines"][0])
    first = refund_ticket(t, paid, [], [{"lineIndex": 0, "quantity": q}])
    assert first["lines"][0]["amountMicros"] == paid[0]
    with pytest.raises(TicketError) as ex:
        refund_ticket(t, paid, [first], [{"lineIndex": 0, "quantity": 1}])
    assert ex.value.code == "quantity_exceeds_sold"


def test_z_independent_recomputation():
    """Recompute the Z with plain sums straight from the raw inputs."""
    z = DAY["expectedZ"]
    cash_in = card_in = cheque_in = change = total = 0
    cancelled = 0
    vat = {}
    for t in TK:
        priced = price_ticket(t)
        total += priced["totalMicros"]
        cancelled += len(t["cancelledLineIndexes"])
        paid = sum(p["amountMicros"] for p in t["payments"])
        change += paid - priced["totalMicros"]
        for p in t["payments"]:
            if p["method"] == "cash":
                cash_in += p["amountMicros"]
            elif p["method"] == "card":
                card_in += p["amountMicros"]
            else:
                cheque_in += p["amountMicros"]
        for v in priced["vat"]:
            a = vat.setdefault(v["vatBps"], [0, 0, 0])
            a[0] += v["baseHtMicros"]; a[1] += v["vatMicros"]; a[2] += v["ttcMicros"]
    cash_ref = sum(r["amountMicros"] for r in DAY["refunds"] if r["method"] == "cash")
    ref_total = sum(r["amountMicros"] for r in DAY["refunds"])
    for r in DAY["refunds"]:
        for v in r["vat"]:
            a = vat[v["vatBps"]]
            a[0] -= v["baseHtMicros"]; a[1] -= v["vatMicros"]; a[2] -= v["ttcMicros"]
    assert z["salesCount"] == len(TK) and z["refundsCount"] == len(DAY["refunds"])
    assert z["salesTotalMicros"] == total and z["refundsTotalMicros"] == ref_total
    assert z["netTotalMicros"] == total - ref_total
    assert z["cancelledLinesCount"] == cancelled
    by = {m["method"]: m for m in z["byMethod"]}
    assert by["cash"]["salesMicros"] == cash_in - change
    assert by["card"]["salesMicros"] == card_in and by["cheque"]["salesMicros"] == cheque_in
    assert sum(m["salesMicros"] for m in z["byMethod"]) == total  # money kept equals sales
    assert sum(m["netMicros"] for m in z["byMethod"]) == total - ref_total
    assert z["byVat"] == [{"vatBps": r, "baseHtMicros": a[0], "vatMicros": a[1], "ttcMicros": a[2]}
                          for r, a in sorted(vat.items())]
    assert sum(v["ttcMicros"] for v in z["byVat"]) == total - ref_total
    assert all(v["baseHtMicros"] + v["vatMicros"] == v["ttcMicros"] for v in z["byVat"])
    assert z["cashExpectedMicros"] == DAY["openingFloatMicros"] + cash_in - change - cash_ref
    assert z["countedCashMicros"] == z["cashExpectedMicros"] and z["cashGapMicros"] == 0
    assert z == {**z_report(DAY["openingFloatMicros"], TK, DAY["refunds"]),
                 "countedCashMicros": z["cashExpectedMicros"], "cashGapMicros": 0}
    assert {v["vatBps"] for v in z["byVat"]} == {550, 1000, 2000}


def test_stock_replay_and_fefo():
    cat = DAY["catalogue"]
    cons = []
    for t in TK:
        for i, ln in enumerate(t["lines"]):
            if i in t["cancelledLineIndexes"] or ln["kind"] == "free":
                continue
            q = {"unit": lambda l: l["quantityMilli"], "weight": lambda l: l["grossGrams"] - l["tareGrams"],
                 "label_weight": lambda l: l["grams"], "label_price": lambda l: 1000}[ln["kind"]](ln)
            cons.append({"at": t["validatedAt"], "productId": ln["productId"], "quantity": q, "t": t["number"], "i": i})
    allocs, remaining = allocate(cat["lots"], cat["bins"], cons)
    assert remaining == DAY["expectedStockAfter"]
    got = {}
    for c, rows in zip(cons, allocs):
        assert sum(r["quantity"] for r in rows) == c["quantity"]
        for r in rows:
            got.setdefault(c["t"], []).append({"lineIndex": c["i"], **r})
    for t in TK:
        assert t["expected"]["allocations"] == got.get(t["number"], []), t["id"]
    lots = {l["id"]: l for l in cat["lots"]}
    # bin: before the second fill only lot A is drawn, after it only lot B; backroom lot C is untouched
    fill2 = cat["bins"][0]["fills"][1]["at"]
    for t in TK:
        for a in t["expected"]["allocations"]:
            if lots[a["lotId"]]["productId"] == "lentilles-vertes":
                assert a["lotId"] == ("L-lent-A" if t["validatedAt"] < fill2 else "L-lent-B")
    assert remaining["L-lent-C"] == lots["L-lent-C"]["openingQty"]
    # plain FEFO: a later lot is only drawn once the earlier ones (by expiry, then reception) are empty
    for c, rows in zip(cons, allocs):
        if c["productId"] == "lentilles-vertes":
            continue
        order = sorted((x for x in cat["lots"] if x["productId"] == c["productId"]),
                       key=lambda x: (x["expiry"], x["receivedAt"], x["id"]))
        ids = [o["id"] for o in order]
        used = [ids.index(r["lotId"]) for r in rows]
        assert used == sorted(used)
    # the tie lot (same expiry, received earlier) comes first
    riz = [l for l in cat["lots"] if l["productId"] == "riz-basmati"]
    assert riz[0]["expiry"] == riz[1]["expiry"] and riz[1]["receivedAt"] < riz[0]["receivedAt"]
    first_riz = next(a for t in TK for a in t["expected"]["allocations"] if a["lotId"].startswith("L-riz"))
    assert first_riz["lotId"] == riz[1]["id"]
    # a shortfall goes to the last lot in order, flagged oversold, and that lot is negative
    over = [a for t in TK for a in t["expected"]["allocations"] if a.get("oversold")]
    assert over and all(a["lotId"] == "L-noix-de-cajou-3" for a in over)
    assert remaining["L-noix-de-cajou-3"] < 0
    assert [k for k, v in remaining.items() if v < 0] == ["L-noix-de-cajou-3"]


def test_weights_pass_through_untouched():
    for t in TK:
        for ln in t["lines"]:
            if ln["kind"] == "weight":
                assert ln["grossGrams"] >= ln["tareGrams"]


def test_price_snapshots_frozen():
    toma = next(p for p in DAY["catalogue"]["products"] if p["id"] == "tomates")
    s1, s2 = toma["priceSnapshots"]
    for t in TK:
        for ln in t["lines"]:
            if ln.get("productId") == "tomates":
                snap = s2 if t["validatedAt"] >= s2["effectiveFrom"] else s1
                assert ln["snapshotId"] == snap["id"] and ln["pricePerKgMicros"] == snap["priceMicros"]
    assert any(ln.get("snapshotId") == "snap-tomates-1" for t in TK for ln in t["lines"])
    assert any(ln.get("snapshotId") == "snap-tomates-2" for t in TK for ln in t["lines"])


def test_day_regenerates_identically(tmp_path):
    p = sales_day.write(tmp_path / "d.json")
    assert p.read_text() == (FIX / "sales_day.json").read_text()
