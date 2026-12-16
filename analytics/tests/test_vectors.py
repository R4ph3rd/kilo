import json
from decimal import Decimal

from kilo_analytics import vectors
from kilo_analytics.pricing import compute_from_inputs
from kilo_analytics.scoring import low_stock_flags, score_products, tiles


def test_counts_and_fields():
    pv = vectors.pricing_vectors()
    sv = vectors.scoring_vectors()
    assert len(pv) >= 50 and len(sv) >= 30
    for c in pv + sv:
        assert set(c) - {"kind"} == {"id", "inputs", "expected", "rationale"} and c["rationale"]
    assert len({c["id"] for c in pv}) == len(pv)
    assert len({c["id"] for c in sv}) == len(sv)


def test_spec_values_present():
    by = {c["id"]: c for c in vectors.pricing_vectors()}
    assert by["lentils"]["expected"]["rounded_ttc"] == "6.30"
    assert by["tomatoes"]["expected"]["rounded_ttc"] == "3.95"
    assert by["lentils"]["expected"]["computed_ttc"].startswith("6.29")
    assert by["tomatoes"]["expected"]["computed_ttc"].startswith("3.93")


def test_floor_cases_cover_both_outcomes():
    acc = [c["expected"].get("accepted") for c in vectors.pricing_vectors() if "accepted" in c["expected"]]
    assert True in acc and False in acc


def test_regeneration_deterministic(tmp_path, monkeypatch):
    monkeypatch.setattr(vectors, "FIXTURES", tmp_path / "a")
    vectors.main()
    monkeypatch.setattr(vectors, "FIXTURES", tmp_path / "b")
    vectors.main()
    for name in ("pricing_vectors.json", "scoring_vectors.json"):
        a = (tmp_path / "a" / name).read_bytes()
        assert a == (tmp_path / "b" / name).read_bytes()
        assert a == (vectors.__file__ and (__import__("pathlib").Path(vectors.__file__).resolve().parents[2] / "fixtures" / name).read_bytes())


def test_committed_fixtures_match_oracle():
    root = __import__("pathlib").Path(vectors.__file__).resolve().parents[2] / "fixtures"
    for c in json.loads((root / "pricing_vectors.json").read_text()):
        if c.get("kind", "price") != "price":
            continue  # rules and cost_change kinds are checked in test_pricing.py
        exp = {k: v for k, v in c["expected"].items() if k != "minimum_price_ttc"}
        assert compute_from_inputs(c["inputs"]) == exp
    for c in json.loads((root / "scoring_vectors.json").read_text()):
        if c.get("kind") == "low_stock":
            assert low_stock_flags(c["inputs"]) == c["expected"]
        elif c.get("kind") == "reason":
            assert tiles(c["inputs"]) == c["expected"]
        else:
            assert score_products(c["inputs"]) == c["expected"]


def test_pricing_margin_never_below_target_in_vectors():
    for c in vectors.pricing_vectors():
        if c.get("kind", "price") != "price":
            continue  # kinds covered in test_pricing.py
        assert Decimal(c["expected"]["real_margin_rate"]) >= Decimal(c["inputs"]["target_margin_rate"]) - Decimal("0.0000005")
