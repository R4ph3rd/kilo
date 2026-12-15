"""Checkout golden vectors: `uv run python -m kilo_analytics.checkout_vectors`.

Writes fixtures/checkout_vectors.json (format: docs/plans/m2-checkout/briefs/VECTORS.md).
Cases are hand-written inputs; `expected` comes from the reference engine in ticket.py and a
handful of cases are re-derived by hand in tests/test_checkout.py.
"""

from __future__ import annotations

import json
from pathlib import Path

from .ticket import TicketError, compute_ticket, price_ticket

FIXTURES = Path(__file__).resolve().parents[2] / "fixtures"

ROUNDING = "line totals: half up to the cent (10_000 micros); weight never rounded"


def U(qty, price, vat=550, pid="pu", **kw):
    return {"kind": "unit", "productId": pid, "quantityMilli": qty, "unitPriceMicros": price, "vatBps": vat, **kw}


def W(gross, tare, ppk, vat=550, pid="pw", **kw):
    return {"kind": "weight", "productId": pid, "grossGrams": gross, "tareGrams": tare,
            "pricePerKgMicros": ppk, "vatBps": vat, **kw}


def F(amount, vat=550, cat="c1", **kw):
    return {"kind": "free", "categoryId": cat, "amountMicros": amount, "vatBps": vat, **kw}


def LP(amount, vat=550, pid="pl", **kw):
    return {"kind": "label_price", "productId": pid, "amountMicros": amount, "vatBps": vat, **kw}


def LW(grams, ppk, vat=550, pid="plw", **kw):
    return {"kind": "label_weight", "productId": pid, "grams": grams, "pricePerKgMicros": ppk, "vatBps": vat, **kw}


def pct(bps):
    return {"type": "percent", "bps": bps}


def amt(micros):
    return {"type": "amount", "amountMicros": micros}


def case(id_, note, lines, *, cancelled=(), discount=None, payments="exact"):
    c = {"id": id_, "note": note, "lines": lines, "cancelledLineIndexes": list(cancelled),
         "discount": discount, "payments": []}
    if payments == "exact":
        # one card payment of the exact total when the ticket prices, nothing otherwise
        try:
            total = price_ticket(c)["totalMicros"]
        except TicketError:
            total = 0
        c["payments"] = [{"method": "card", "amountMicros": total}] if total else []
    else:
        c["payments"] = payments
    c["expected"] = compute_ticket(c)
    return c


def cash(n):
    return {"method": "cash", "amountMicros": n}


def card(n):
    return {"method": "card", "amountMicros": n}


def cheque(n):
    return {"method": "cheque", "amountMicros": n}


def build_cases() -> list[dict]:
    C = []
    a = C.append
    # --- one case per line kind and the spec example of the format
    a(case("all-kinds", "One line of every kind, no discount, card exact",
           [U(2000, 1_500_000), W(1234, 0, 3_950_000), F(2_500_000, 2000), LP(7_990_000), LW(1250, 2_990_000)]))
    a(case("unit-integer-qty", "3 pieces at 1.20", [U(3000, 1_200_000)]))
    a(case("unit-fractional-qty", "1.5 piece (milli-units) at 3.30 = 4.95", [U(1500, 3_300_000)]))
    a(case("unit-half-cent-up", "0.5 piece at 10.10 = 5.05 exactly, no rounding needed", [U(500, 10_100_000)]))
    a(case("unit-half-cent-edge", "1.5 piece at 3.35 = 5.025 -> half up to 5.03", [U(1500, 3_350_000)]))
    a(case("unit-below-half-cent", "1.001 piece at 1.00: 1.001 -> 1.00", [U(1001, 1_000_000)]))
    a(case("unit-zero-price", "Free item (price 0) is a valid 0 line, zero-total ticket", [U(1000, 0)]))
    a(case("unit-zero-quantity", "Quantity 0 is rejected", [U(0, 1_000_000)]))
    a(case("unit-negative-quantity", "Negative quantity is rejected", [U(-1000, 1_000_000)]))
    a(case("unit-negative-price", "Negative unit price is rejected", [U(1000, -1_000_000)]))
    a(case("weight-no-tare", "1234 g at 3.95/kg: 4.8743 -> 4.87", [W(1234, 0, 3_950_000)]))
    a(case("weight-with-tare", "Bulk lentils: gross 1085 g, tare 85 g, net 1000 g at 4.89/kg", [W(1085, 85, 4_890_000)]))
    a(case("weight-tare-equals-gross", "Tare equals gross: net 0, line 0, zero-total ticket", [W(320, 320, 4_890_000)]))
    a(case("weight-tare-exceeds-gross", "Tare above gross is rejected", [W(300, 320, 4_890_000)]))
    a(case("weight-negative-gross", "Negative gross weight is rejected", [W(-5, 0, 4_890_000)]))
    a(case("weight-negative-tare", "Negative tare is rejected", [W(500, -5, 4_890_000)]))
    a(case("weight-half-cent-up", "1000 g at 1.005/kg = 1.005 -> 1.01 (half up)", [W(1000, 0, 1_005_000)]))
    a(case("weight-half-cent-up-2", "250 g at 2.02/kg = 0.505 -> 0.51", [W(250, 0, 2_020_000)]))
    a(case("weight-below-half-cent", "1000 g at 1.00499/kg: 1.00499 -> 1.00", [W(1000, 0, 1_004_990)]))
    a(case("weight-one-gram", "1 g at 3.95/kg = 0.00395 -> 0", [W(1, 0, 3_950_000)]))
    a(case("weight-two-grams-half", "2 g at 2.50/kg = 0.005 -> 0.01 (exact half cent)", [W(2, 0, 2_500_000)]))
    a(case("weight-large", "25 kg at 1.59/kg", [W(25_000, 0, 1_590_000)]))
    a(case("weight-tare-small-net", "Gross 87 g, tare 85 g: net 2 g at 16.90/kg = 0.0338 -> 0.03", [W(87, 85, 16_900_000)]))
    a(case("free-simple", "Free amount on a category at 20%", [F(2_500_000, 2000, "c-other")]))
    a(case("free-zero", "Free amount of 0 is a valid 0 line", [F(0)]))
    a(case("free-negative", "Negative free amount is rejected", [F(-1_000_000)]))
    a(case("label-price", "Weighed label with embedded price", [LP(7_990_000)]))
    a(case("label-price-negative", "Negative label price is rejected", [LP(-10_000)]))
    a(case("label-weight", "Weighed label with embedded weight 1250 g at 29.90/kg = 37.375 -> 37.38", [LW(1250, 29_900_000)]))
    a(case("label-weight-half-cent", "Label 500 g at 9.01/kg = 4.505 -> 4.51", [LW(500, 9_010_000)]))
    a(case("label-weight-negative", "Negative label weight is rejected", [LW(-100, 9_010_000)]))
    # --- line discounts
    a(case("line-percent", "10% on a 30.00 line", [U(2000, 15_000_000, discount=pct(1000))]))
    a(case("line-percent-half-cent", "5% of 0.10 = 0.005 -> 0.01, line becomes 0.09",
           [F(100_000, discount=pct(500))]))
    a(case("line-percent-100", "100% on a line: 0", [U(1000, 2_000_000, discount=pct(10_000))]))
    a(case("line-percent-zero", "0% discount changes nothing", [U(1000, 2_000_000, discount=pct(0))]))
    a(case("line-percent-over-100", "Percent above 100% is rejected as discount_exceeds_total", [U(1000, 2_000_000, discount=pct(10_001))]))
    a(case("line-percent-negative", "Negative percent is rejected (invalid_discount)", [U(1000, 2_000_000, discount=pct(-1))]))
    a(case("line-amount", "2.00 off a 5.40 line", [U(1000, 5_400_000, discount=amt(2_000_000))]))
    a(case("line-amount-equals-total", "Amount equal to the line: 0", [U(1000, 5_400_000, discount=amt(5_400_000))]))
    a(case("line-amount-exceeds", "Amount above the line is rejected", [U(1000, 5_400_000, discount=amt(5_400_010))]))
    a(case("line-amount-negative", "Negative discount amount is rejected", [U(1000, 5_400_000, discount=amt(-10_000))]))
    a(case("line-discount-on-weight", "15% on a weighed line: 4.87 -> 0.7305 -> 0.73",
           [W(1234, 0, 3_950_000, discount=pct(1500))]))
    # --- ticket discounts
    a(case("ticket-percent-one-rate", "10% on 24.00 at 5.5%", [U(2000, 12_000_000)], discount=pct(1000)))
    a(case("ticket-percent-mixed", "10% on mixed 5.5 / 10 / 20 lines",
           [U(1000, 7_330_000), F(4_170_000, 1000), F(2_990_000, 2000), W(777, 0, 6_410_000)], discount=pct(1000)))
    a(case("ticket-percent-half-cent", "5% of 0.10 = 0.005 -> 0.01", [F(100_000)], discount=pct(500), payments=[card(90_000)]))
    a(case("ticket-amount-mixed", "1.00 off, spread over three rates",
           [F(3_330_000, 550), F(3_330_000, 1000), F(3_330_000, 2000)], discount=amt(1_000_000)))
    a(case("ticket-remainder-largest", "0.10 off over 2.00 (5.5%) and 1.01 (20%): remainder cent on the largest rate",
           [F(2_000_000, 550), F(1_010_000, 2000)], discount=amt(100_000)))
    a(case("ticket-remainder-tie", "0.03 off over two equal 1.01 lines: floor 1 cent each, remainder on the higher rate",
           [F(1_010_000, 550), F(1_010_000, 2000)], discount=amt(30_000)))
    a(case("ticket-amount-equals-total", "Amount equal to the ticket total: zero-total ticket",
           [U(1000, 4_000_000), F(1_000_000, 2000)], discount=amt(5_000_000)))
    a(case("ticket-amount-exceeds", "Amount above the ticket total is rejected",
           [U(1000, 4_000_000)], discount=amt(4_000_010)))
    a(case("ticket-percent-100", "100% on the ticket: zero total", [U(1000, 4_000_000)], discount=pct(10_000)))
    a(case("ticket-percent-over-100", "Percent above 100% is rejected as discount_exceeds_total", [U(1000, 4_000_000)], discount=pct(12_000)))
    a(case("ticket-amount-negative", "Negative ticket discount is rejected", [U(1000, 4_000_000)], discount=amt(-1)))
    a(case("ticket-and-line-discount", "Line 20% then ticket 5 euros off",
           [U(2000, 9_000_000, discount=pct(2000)), W(1500, 0, 3_000_000, 1000)], discount=amt(5_000_000)))
    a(case("ticket-discount-ignores-cancelled", "Ticket 10% is computed on the active lines only",
           [U(1000, 8_000_000), U(1000, 20_000_000)], cancelled=[1], discount=pct(1000)))
    # --- VAT
    a(case("vat-550", "Single rate 5.5%", [U(1000, 1_050_000)]))
    a(case("vat-1000", "Single rate 10%", [U(1000, 1_050_000, 1000)]))
    a(case("vat-2000", "Single rate 20%", [U(1000, 1_050_000, 2000)]))
    a(case("vat-mixed", "Three rates, two lines on 5.5%",
           [U(1000, 3_450_000), F(1_250_000, 1000), F(8_990_000, 2000), W(400, 0, 4_250_000)]))
    a(case("vat-ht-half-up", "TTC 1.05 at 5.5%: HT 0.995261 (half up on micros)", [F(1_050_000)]))
    a(case("vat-zero-rate", "VAT 0 bps is accepted", [F(1_000_000, 0)]))
    a(case("vat-negative", "Negative VAT rate is rejected", [F(1_000_000, -550)]))
    a(case("cancelled-line-keeps-total", "Cancelled line keeps its net in lineTotalsMicros; the ticket ignores it",
           [U(1000, 2_000_000, discount=pct(1000)), U(2000, 3_000_000)], cancelled=[0]))
    a(case("line-discount-sum-active-only", "lineDiscountsMicros sums active lines only (cancelled line 0 has a discount)",
           [U(1000, 2_000_000, discount=pct(1000)), U(1000, 5_000_000, discount=amt(500_000))], cancelled=[0]))
    # --- cancelled lines
    a(case("cancel-one", "Second line cancelled", [U(1000, 2_000_000), U(1000, 5_000_000), F(1_000_000)], cancelled=[1]))
    a(case("cancel-all", "Every line cancelled: zero-total ticket", [U(1000, 2_000_000), F(1_000_000)], cancelled=[0, 1]))
    a(case("cancel-invalid-line-still-rejected", "A cancelled line is still validated (tare above gross)",
           [W(300, 320, 4_890_000), U(1000, 1_000_000)], cancelled=[0]))
    a(case("cancel-index-out-of-range", "Cancel index outside the lines is rejected", [U(1000, 1_000_000)], cancelled=[3]))
    a(case("cancel-removes-rate", "Cancelling the only 20% line removes that VAT row",
           [U(1000, 1_000_000), F(2_000_000, 2000)], cancelled=[1]))
    # --- payments
    a(case("pay-cash-exact", "Cash exact", [U(1000, 4_500_000)], payments=[cash(4_500_000)]))
    a(case("pay-cash-change", "50 euro note for 37.40", [U(2000, 18_700_000)], payments=[cash(50_000_000)]))
    a(case("pay-card", "Card exact", [U(1000, 4_500_000)], payments=[card(4_500_000)]))
    a(case("pay-cheque", "Cheque exact", [U(1000, 24_500_000)], payments=[cheque(24_500_000)]))
    a(case("pay-voucher", "Voucher exact (kept in the type, not offered)", [U(1000, 4_500_000)],
           payments=[{"method": "voucher", "amountMicros": 4_500_000}]))
    a(case("pay-split-cash-card", "Split: 10 cash and the rest by card", [U(1000, 27_800_000)],
           payments=[cash(10_000_000), card(17_800_000)]))
    a(case("pay-split-change", "Split with change: cash 20 note, card 5, total 22.30",
           [U(1000, 22_300_000)], payments=[card(5_000_000), cash(20_000_000)]))
    a(case("pay-split-cash-cheque", "Split cash and cheque, exact", [U(1000, 40_000_000)],
           payments=[cheque(30_000_000), cash(10_000_000)]))
    a(case("pay-insufficient", "Paid 9.99 for 10.00", [U(1000, 10_000_000)], payments=[cash(9_990_000)]))
    a(case("pay-none-for-nonzero", "No payment for a non-zero ticket", [U(1000, 10_000_000)], payments=[]))
    a(case("pay-card-overpay", "Card above the total: no change from card (overpayment_non_cash)", [U(1000, 10_000_000)], payments=[card(10_010_000)]))
    a(case("pay-change-exceeds-cash", "Cash 2 plus cheque 20 for 15.00: change 7 exceeds the cash given (overpayment_non_cash)",
           [U(1000, 15_000_000)], payments=[cash(2_000_000), cheque(20_000_000)]))
    a(case("pay-change-equals-cash", "Cash 5 plus card 12 for 12.00: change 5 equals the cash given (allowed)",
           [U(1000, 12_000_000)], payments=[cash(5_000_000), card(12_000_000)]))
    a(case("pay-negative-amount", "A negative payment is rejected", [U(1000, 5_000_000)], payments=[cash(-1), card(5_010_000)]))
    a(case("zero-total-no-payment", "Zero-total ticket with no payment is valid",
           [W(320, 320, 4_890_000)], payments=[]))
    a(case("zero-total-with-cash", "Zero-total ticket where the customer hands 5 cash: change 5", [F(0)], payments=[cash(5_000_000)]))
    a(case("pay-after-discount", "Payment checked against the discounted total",
           [U(1000, 10_000_000)], discount=pct(2500), payments=[cash(7_500_000)]))
    a(case("pay-after-discount-short", "7.49 paid against a discounted total of 7.50",
           [U(1000, 10_000_000)], discount=pct(2500), payments=[cash(7_490_000)]))
    return C


def build() -> dict:
    return {"version": 1, "rounding": ROUNDING, "cases": build_cases()}


def write(path: Path | None = None) -> Path:
    path = path or FIXTURES / "checkout_vectors.json"
    data = build()
    lines = ['{', f'"version": {data["version"]},', f'"rounding": {json.dumps(data["rounding"])},', '"cases": [']
    cs = data["cases"]
    for i, c in enumerate(cs):
        lines.append(json.dumps(c, separators=(",", ":"), ensure_ascii=False) + ("," if i < len(cs) - 1 else ""))
    lines += [']', '}']
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return path


if __name__ == "__main__":
    p = write()
    print(f"wrote {p} ({len(build_cases())} cases)")
