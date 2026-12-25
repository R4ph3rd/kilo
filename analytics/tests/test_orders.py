"""Orders reference, golden vectors and trial sample orders (K-ANA-014). Synthetic data."""
import json
import re
from pathlib import Path

import pytest

from kilo_analytics import order_vectors, orders, pilot

FIX = Path(__file__).resolve().parents[1] / "fixtures"
CASES = json.loads(order_vectors.PATH.read_text(encoding="utf-8"))["cases"]


def test_vectors_current_and_deterministic(tmp_path):
    again = order_vectors.write(tmp_path / "orders.json")
    assert again.read_bytes() == order_vectors.PATH.read_bytes(), "committed fixture is stale"


def test_vectors_shape_and_coverage():
    assert len(CASES) >= 40 and len({c["name"] for c in CASES}) == len(CASES)
    for c in CASES:
        assert set(c) == {"name", "storefront", "request", "now", "expected"}
        assert set(c["request"]) == {"lines", "slot"}
        assert set(c["expected"]) == {"ok", "estimatedTotal", "errors", "slots"}
    codes = {e for c in CASES for e in c["expected"]["errors"]}
    assert codes == {"orders_disabled", "invalid_request", "empty_order", "too_many_lines", "duplicate_product",
                     "unknown_product", "out_of_stock", "wrong_kind", "invalid_quantity", "slot_unavailable"}


@pytest.mark.parametrize("quantity,price,expected", [
    (750, 2_850_000, 2_140_000),   # 2.1375 EUR
    (100, 50_000, 10_000),         # exactly half a cent
    (500, 4_350_000, 2_180_000),   # 2.175 EUR
    (130, 4_350_000, 570_000),     # 0.5655 EUR
    (2000, 3_900_000, 7_800_000),
])
def test_line_estimate_by_hand(quantity, price, expected):
    assert orders.line_estimate(quantity, price) == expected


def _starts(now, hours, **over):
    cfg = {"slotMinutes": 60, "minPrepMinutes": 0, "maxDaysAhead": 0, "openingHours": hours, **over}
    return [s["start"][11:16] for s in orders.available_slots(cfg, now)]


def test_slots_by_hand():
    day = {str(d): ["09:00", "11:00"] for d in range(7)}
    assert _starts("2026-12-24T00:00:00.000Z", day) == ["08:00", "09:00"]  # UTC+1
    assert _starts("2026-07-02T00:00:00.000Z", day) == ["07:00", "08:00"]  # UTC+2
    night = {"6": ["00:00", "05:00"]}
    # 29 March 2026: 02:00 does not exist, its instant is the one of 03:00 and is listed once
    assert _starts("2026-03-28T23:00:00.000Z", night) == ["23:00", "00:00", "01:00", "02:00"]
    # 25 October 2026: 02:00 happens twice, only the first occurrence is a slot
    assert _starts("2026-10-24T22:00:00.000Z", night) == ["22:00", "23:00", "00:00", "02:00", "03:00"]


@pytest.fixture(scope="module", params=["bulk", "greengrocer"])
def ds(request):
    return json.loads((FIX / pilot.FILES[request.param]).read_text(encoding="utf-8"))


def test_trial_settings(ds):
    value = ds["orders"]["settings"]["value"]
    assert value["enabled"] is (ds["kind"] == "greengrocer")
    assert value["openingHours"] == ds["store"]["opening_hours"]


def test_trial_sample_orders(ds):
    block = ds["orders"]
    assert block["synthetic"] is True and 3 <= len(block["samples"]) <= 5
    products = {p["ref"]: p for p in ds["products"]}
    hours = block["settings"]["value"]["openingHours"]
    for o in block["samples"]:
        assert o["synthetic"] is True and o["lines"]
        opening, closing = hours[str(o["slot_day"] % 7)]
        assert opening <= o["slot_start"] < o["slot_end"] <= closing
        assert 0 <= o["slot_day"] - o["placed_day"] <= 1 + block["settings"]["value"]["maxDaysAhead"]
        assert len({l["product"] for l in o["lines"]}) == len(o["lines"])
        for l in o["lines"]:
            p = products[l["product"]]
            assert l["label"] == p["name"] and l["vat_bps"] == p["vat_bps"]
            assert l["kind"] == ("weight" if p["sale_unit"] == "kg" else "unit")
            assert l["estimated_micros"] == orders.line_estimate(l["quantity"], l["unit_price_ttc_micros"])
        assert o["estimated_total_micros"] == sum(l["estimated_micros"] for l in o["lines"])


def test_trial_orders_have_no_realistic_personal_data(ds):
    for o in ds["orders"]["samples"]:
        assert set(o["customer"]) == {"display_name", "phone"}
        assert re.fullmatch(r"Client essai \d+", o["customer"]["display_name"])
        assert re.fullmatch(r"00 00 00 00 \d\d", o["customer"]["phone"])
    text = json.dumps(ds["orders"], ensure_ascii=False).lower()
    assert "@" not in text and "email" not in text and "password" not in text
    assert not re.search(r"(?:\+33|\b0[1-9])(?:[ .-]?\d\d){4}\b", text)
