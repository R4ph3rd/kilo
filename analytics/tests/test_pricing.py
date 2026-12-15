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
