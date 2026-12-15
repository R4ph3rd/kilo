import random
from decimal import Decimal
from fractions import Fraction

from kilo_analytics.pricing import compute_price


def test_lentils():
    r = compute_price("38.00", "0", "10", "0.02", "0.35", "0.055", "0.05")
    assert str(r.cost) == "3.877551"
    assert r.computed_ttc.quantize(Decimal("0.01")) == Decimal("6.29")
    assert r.rounded_ttc == Decimal("6.30")
    assert r.real_margin_rate.quantize(Decimal("0.001")) == Decimal("0.351")


def test_tomatoes():
    r = compute_price("14.40", "0", "6", "0.08", "0.30", "0.055", "0.05")
    assert r.computed_ttc.quantize(Decimal("0.01")) == Decimal("3.93")
    assert r.rounded_ttc == Decimal("3.95")
    assert r.real_margin_rate.quantize(Decimal("0.001")) == Decimal("0.303")


def test_exact_step_not_pushed_up():
    r = compute_price("1.00", "0", "1", "0", "0.50", "0.20", "0.10")
    assert r.rounded_ttc == Decimal("2.40")


def test_floor():
    args = ("38.00", "0", "10", "0.02", "0.35", "0.055", "0.05")
    assert compute_price(*args, floor_margin_rate="0.30", proposed_price_ttc="5.85").accepted is True
    assert compute_price(*args, floor_margin_rate="0.30", proposed_price_ttc="5.84").accepted is False


def test_property_margin_at_least_target():
    rnd = random.Random(7)
    for _ in range(10_000):
        P = f"{rnd.randint(1, 500000) / 100:.2f}"
        f = f"{rnd.randint(0, 20) / 100:.2f}"
        Q = f"{rnd.randint(1, 100000) / 100:.2f}"
        p = f"{rnd.randint(0, 40) / 100:.2f}"
        m = f"{rnd.randint(0, 70) / 100:.2f}"
        t = rnd.choice(["0", "0.055", "0.10", "0.20"])
        step = rnd.choice(["0.05", "0.10"])
        r = compute_price(P, f, Q, p, m, t, step)
        assert r.margin_exact >= Fraction(m), (P, f, Q, p, m, t, step)
        assert r.rounded_exact >= r.computed_exact
        assert r.rounded_exact - r.computed_exact < Fraction(step)


# ---- K-ANA-004: fixture-level checks

import json
from pathlib import Path

from kilo_analytics.pricing import compute_from_inputs, compute_with_rules, cost_change, effective_rule

VECTORS = json.loads((Path(__file__).resolve().parents[1] / "fixtures" / "pricing_vectors.json").read_text())
BY_ID = {c["id"]: c for c in VECTORS}


def test_fixture_size_and_ids_unique():
    assert len(VECTORS) >= 100
    assert len(BY_ID) == len(VECTORS)
    assert all(c["rationale"] for c in VECTORS)


def test_golden_examples_in_fixture():
    for id_, price, margin in [("lentils", "6.30", "0.351"), ("tomatoes", "3.95", "0.303")]:
        e = BY_ID[id_]["expected"]
        assert e["rounded_ttc"] == price
        assert Decimal(e["real_margin_rate"]).quantize(Decimal("0.001")) == Decimal(margin)
    assert BY_ID["lentils"]["expected"]["cost"] == "3.877551"
    assert BY_ID["tomatoes"]["expected"]["cost"] == "2.608696"


def test_fixture_matches_reference():
    for c in VECTORS:
        k = c.get("kind", "price")
        if k == "price":
            assert compute_from_inputs(c["inputs"]) == {kk: vv for kk, vv in c["expected"].items() if kk != "minimum_price_ttc"}, c["id"]
        elif k == "rules":
            assert compute_with_rules(c["inputs"]) == c["expected"], c["id"]
        else:
            assert cost_change(**c["inputs"]) == c["expected"], c["id"]


def test_margin_property_on_all_non_floor_cases():
    n = 0
    for c in VECTORS:
        k = c.get("kind", "price")
        if k == "cost_change":
            continue
        inp = dict(c["inputs"])
        if k == "rules":
            _, rule = effective_rule(inp.pop("rules"))
            inp["target_margin_rate"] = rule["target_margin_rate"]
        inp.pop("floor_margin_rate", None)
        inp.pop("proposed_price_ttc", None)
        if Fraction(inp["parcel_price_ht"]) == 0:
            continue
        r = compute_price(**inp)
        assert r.margin_exact >= Fraction(inp["target_margin_rate"]), c["id"]
        assert r.rounded_exact % Fraction(inp["step"]) == 0, c["id"]
        n += 1
    assert n >= 80


def test_hierarchy_levels_covered_and_ordered():
    levels = {BY_ID[i]["expected"]["rule_level"] for i in BY_ID if BY_ID[i].get("kind") == "rules"}
    assert levels == {"product", "category", "store"}
    assert effective_rule({"product": {"a": 1}, "category": {"a": 2}, "store": {"a": 3}})[0] == "product"
    assert effective_rule({"product": None, "category": {"a": 2}, "store": {"a": 3}})[0] == "category"
    assert effective_rule({"product": None, "category": None, "store": {"a": 3}})[0] == "store"


def test_refused_proposals_report_minimum():
    refused = [c for c in VECTORS if c["expected"].get("accepted") is False and "minimum_price_ttc" in c["expected"]]
    assert len(refused) >= 8
    for c in refused:
        e = c["expected"]
        assert e["minimum_price_ttc"] == e["floor_price_ttc"]
        assert Decimal(c["inputs"]["proposed_price_ttc"]) < Decimal(e["minimum_price_ttc"])


def test_cost_change_threshold_boundary():
    assert cost_change("4.00", "4.1196")["propose"] is False
    assert cost_change("4.00", "4.12")["propose"] is False
    assert cost_change("4.00", "4.1204")["propose"] is True
    assert cost_change("4.00", "3.88")["propose"] is False
    assert cost_change("4.00", "3.8796")["propose"] is True
    assert BY_ID["cost-change-micro-over"]["expected"]["propose"] is True
