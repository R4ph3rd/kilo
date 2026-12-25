"""Reference implementation of click and collect orders (K-ANA-014, M9): slot listing, request
validation and estimated total. Source: docs/modules/platform.md, "Orders (M9)", plus the limits
and error codes of packages/core/src/orders.

Money is Decimal (micro-euros), rounded half up to the cent per line, like the till. Wall-clock
times use `zoneinfo` (system tz database). Slots are generated on the UTC timeline between the
opening and closing instants of the local day: sorted, without duplicates or gaps. A wall time that
does not exist (spring forward) maps forward by the length of the gap. A wall time that happens
twice (fall back) means its first occurrence for opening and its last for closing.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import ROUND_HALF_UP, Decimal
from zoneinfo import ZoneInfo

PARIS = ZoneInfo("Europe/Paris")
MAX_LINES = 50
MAX_PIECES_MILLI = 50_000
MIN_GRAMS = 100
MAX_GRAMS = 10_000
CENT = Decimal(10_000)


def parse_instant(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00")).astimezone(timezone.utc)


def iso(d: datetime) -> str:
    return d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.") + f"{d.microsecond // 1000:03d}Z"


def _minutes(value: object) -> int | None:
    """Minutes after midnight of "HH:MM" (00:00 to 23:59, or 24:00), else None."""
    if not isinstance(value, str) or len(value) != 5 or value[2] != ":":
        return None
    h, m = value[:2], value[3:]
    if not (h + m).isascii() or not (h + m).isdigit():
        return None
    total = int(h) * 60 + int(m)
    return total if int(m) < 60 and total <= 24 * 60 else None


def _instant(wall: datetime, last: bool) -> datetime:
    """UTC instant of a naive Paris wall time (see the module docstring for DST)."""
    first, second = (wall.replace(tzinfo=PARIS, fold=f).astimezone(timezone.utc) for f in (0, 1))
    # In a gap, fold=0 (offset before the change) is already the forward mapping and is the later one.
    repeated = first < second
    return second if last and repeated else first


def available_slots(settings: dict, now: str) -> list[dict]:
    """Slots bookable at `now`, whether or not ordering is enabled."""
    size, prep, ahead = settings["slotMinutes"], settings["minPrepMinutes"], settings["maxDaysAhead"]
    if not (size >= 5 and prep >= 0 and 0 <= ahead <= 60):
        return []
    now_utc = parse_instant(now)
    today = now_utc.astimezone(PARIS).date()
    earliest = now_utc + timedelta(minutes=prep)
    length = timedelta(minutes=size)
    starts: list[datetime] = []
    for i in range(ahead + 1):
        day = today + timedelta(days=i)
        hours = settings["openingHours"].get(str(day.weekday()))
        if not hours:
            continue
        opening, closing = _minutes(hours[0]), _minutes(hours[1])
        if opening is None or closing is None:
            continue
        midnight = datetime(day.year, day.month, day.day)
        start = _instant(midnight + timedelta(minutes=opening), last=False)
        end_of_day = _instant(midnight + timedelta(minutes=closing), last=True)
        while start + length <= end_of_day:
            if start >= earliest:
                starts.append(start)
            start += length
    return [{"start": iso(s), "end": iso(s + length)} for s in starts]


def _is_int(v: object) -> bool:
    """A JSON number with an integer value (JavaScript safe integer range). Booleans excluded."""
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return False
    return abs(v) <= 2**53 - 1 and v == int(v)


def validate(request: object, storefront: dict, now: str) -> tuple[list[str], list[dict]]:
    """(error codes, clean lines). Line errors in line order, `slot_unavailable` last."""
    settings = storefront["ordering"]
    if not settings["enabled"]:
        return ["orders_disabled"], []
    if not isinstance(request, dict) or not isinstance(request.get("lines"), list) or not isinstance(request.get("slot"), dict):
        return ["invalid_request"], []
    start, end = request["slot"].get("start"), request["slot"].get("end")
    if not isinstance(start, str) or not isinstance(end, str):
        return ["invalid_request"], []
    raw_lines = request["lines"]
    if not raw_lines:
        return ["empty_order"], []
    if len(raw_lines) > MAX_LINES:
        return ["too_many_lines"], []

    products = {p["id"]: p for p in storefront["products"]}
    seen: set[str] = set()
    errors: list[str] = []
    lines: list[dict] = []
    for raw in raw_lines:
        code = _line_error(raw, products, seen)
        if code:
            errors.append(code)
        else:
            lines.append({"productId": raw["productId"], "kind": raw["kind"], "quantity": int(raw["quantity"])})

    try:
        wanted = (parse_instant(start), parse_instant(end))
    except ValueError:
        wanted = None
    if wanted not in [(parse_instant(s["start"]), parse_instant(s["end"])) for s in available_slots(settings, now)]:
        errors.append("slot_unavailable")
    return errors, lines


def _line_error(raw: object, products: dict, seen: set[str]) -> str | None:
    if not isinstance(raw, dict) or not isinstance(raw.get("productId"), str):
        return "invalid_request"
    pid, kind, quantity = raw["productId"], raw.get("kind"), raw.get("quantity")
    if kind not in ("unit", "weight"):
        return "invalid_request"
    if pid in seen:
        return "duplicate_product"
    seen.add(pid)
    product = products.get(pid)
    if product is None:
        return "unknown_product"
    if product["availability"] == "out":
        return "out_of_stock"
    if kind != ("weight" if product["unit"] == "kg" else "unit"):
        return "wrong_kind"
    if not _is_int(quantity):
        return "invalid_quantity"
    q = int(quantity)
    ok = (0 < q <= MAX_PIECES_MILLI and q % 1000 == 0) if kind == "unit" else MIN_GRAMS <= q <= MAX_GRAMS
    return None if ok else "invalid_quantity"


def unit_price(product: dict) -> int:
    """Price the customer sees: the promo price when there is one (D11)."""
    return product["promo"]["priceTtcMicros"] if "promo" in product else product["priceTtcMicros"]


def line_estimate(quantity: int, price_micros: int) -> int:
    """quantity (grams or milli-units) * price (per kg or per piece) / 1000, half up to the cent."""
    cents = (Decimal(quantity) * Decimal(price_micros) / Decimal(1000) / CENT).quantize(Decimal(1), ROUND_HALF_UP)
    return int(cents * CENT)


def estimated_total(lines: list[dict], storefront: dict) -> int:
    """Sum of the rounded lines (each line is rounded, not the sum)."""
    products = {p["id"]: p for p in storefront["products"]}
    return sum(line_estimate(l["quantity"], unit_price(products[l["productId"]])) for l in lines)


def evaluate(storefront: dict, request: object, now: str) -> dict:
    """The `expected` object of a golden vector."""
    errors, lines = validate(request, storefront, now)
    return {
        "ok": not errors,
        "estimatedTotal": None if errors else estimated_total(lines, storefront),
        "errors": errors,
        "slots": available_slots(storefront["ordering"], now),
    }
