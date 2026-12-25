"""Reference for the generated storefront image prompt (K-ANA-012).

Rules of ``packages/core/src/storefront/image-prompt.ts``, written independently in Python:
canonical input, prompt text, source hash and prompt hash. Stdlib only.

Where JavaScript and Python differ, JavaScript wins:
- string order is UTF-16 code unit order, not code point order;
- only the listed separator characters are collapsed (not everything Python calls a space);
- an integral float such as ``1000.0`` is a valid quantity (JSON ``1000.0`` is ``1000``).
"""

from __future__ import annotations

import hashlib
import json
import re
import unicodedata
from typing import Any

NAME_MAX = 80
FIELD_MAX = 60
WORD_MAX = 40
WORDS_MAX = 10
MAX_SAFE_INTEGER = 2**53 - 1

# Soft hyphen and bidi isolates sit inside words: they are deleted, not turned into a space.
DELETED = re.compile("[\u00ad\u2066-\u2069]")
# Controls, every kind of space, invisible format characters, lone surrogates, double quote.
SEPARATORS = re.compile(
    "[\u0000-\u0020\"\u007f-\u00a0\u1680\u2000-\u200f\u2028-\u202f"
    "\u205f-\u2064\u3000\ud800-\udfff\ufeff]+"
)

PRODUCT_PRESENTATION = {
    "bulk": "loose bulk goods in an open kraft paper bag, some spilling onto a light wooden shelf.",
    "produce": "fresh whole produce arranged in a light wooden crate, as on a store shelf.",
    "packaged": "one item in plain unlabelled packaging, standing on a light wooden store shelf.",
}
LINE_PRESENTATION = {
    "bulk": "loose in an open kraft paper bag",
    "produce": "fresh whole produce",
    "packaged": "in plain unlabelled packaging",
}
STYLE = (
    "Style: warm natural light, realistic textures and natural imperfections, "
    "shallow depth of field, light wood background."
)
RULES = (
    "Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, "
    "no watermark, no brand, no people, no hands."
)
PRODUCT_INTRO = (
    "Photorealistic product photograph for the online shop of a French bulk grocer and "
    "greengrocer. The product names are in French."
)
BASKET_INTRO = (
    "Photorealistic photograph of one grocery basket for the online shop of a French bulk "
    "grocer and greengrocer. The product names are in French."
)
BASKET_CONTENTS = (
    "Contents, all visible and recognisable, and nothing else "
    "(details are never written in the image):"
)
BASKET_PRESENTATION = "Presentation: everything arranged together in one light wooden crate."


def clean_text(value: Any, maximum: int) -> str:
    """NFC, deleted characters removed, separator runs to one space, trimmed, at most ``maximum`` code points."""
    if not isinstance(value, str):
        return ""
    kept = DELETED.sub("", unicodedata.normalize("NFC", value))
    flat = SEPARATORS.sub(" ", kept).strip(" ")
    return flat[:maximum].strip(" ")


def _utf16(text: str) -> bytes:
    return text.encode("utf-16-be", "surrogatepass")


def canonical_json(value: Any) -> str:
    """Sorted keys, no whitespace. For the shapes used here: str, int, list, dict."""
    if isinstance(value, str):
        return json.dumps(value, ensure_ascii=False)
    if isinstance(value, int) and not isinstance(value, bool):
        return str(value)
    if isinstance(value, list):
        return "[" + ",".join(canonical_json(v) for v in value) + "]"
    if isinstance(value, dict):
        items = (
            f"{canonical_json(k)}:{canonical_json(value[k])}" for k in sorted(value, key=_utf16)
        )
        return "{" + ",".join(items) + "}"
    raise TypeError(f"unsupported {type(value).__name__}")


def _sheet(value: dict) -> dict:
    name = clean_text(value.get("name"), NAME_MAX)
    if not name:
        raise TypeError("image prompt: empty name")
    kind = value.get("kind")
    if not isinstance(kind, str) or kind not in PRODUCT_PRESENTATION:
        raise TypeError("image prompt: unknown kind")
    out: dict[str, Any] = {"name": name, "kind": kind}
    for key in ("category", "origin", "variety"):
        cleaned = clean_text(value.get(key), FIELD_MAX)
        if cleaned:
            out[key] = cleaned
    raw = value.get("labelWords")
    if raw is None:
        raw = []
    if not isinstance(raw, list):
        raise TypeError("image prompt: labelWords is not a list")
    words = {clean_text(w, WORD_MAX) for w in raw} - {""}
    if words:
        out["labelWords"] = sorted(words, key=_utf16)[:WORDS_MAX]
    return out


def _line(value: Any) -> dict:
    if not isinstance(value, dict):
        raise TypeError("image prompt: line is not an object")
    quantity = value.get("quantity")
    if isinstance(quantity, float) and quantity.is_integer():
        quantity = int(quantity)
    if (
        not isinstance(quantity, int)
        or isinstance(quantity, bool)
        or not 0 < quantity <= MAX_SAFE_INTEGER
    ):
        raise TypeError("image prompt: quantity must be a positive integer")
    unit = value.get("unit")
    if unit not in ("kg", "piece"):
        raise TypeError("image prompt: unknown unit")
    return {**_sheet(value), "quantity": quantity, "unit": unit}


def canonical_image_input(value: Any) -> dict:
    """Known fields only, cleaned, label words and basket lines in a fixed order."""
    if not isinstance(value, dict) or value.get("type") not in ("product", "basket"):
        raise TypeError("image prompt: unknown type")
    if value["type"] == "product":
        return {"type": "product", **_sheet(value)}
    lines = value.get("lines")
    if not isinstance(lines, list) or not lines:
        raise TypeError("image prompt: empty basket")
    return {
        "type": "basket",
        "lines": sorted((_line(l) for l in lines), key=lambda l: _utf16(canonical_json(l))),
    }


def _thousandths(n: int) -> str:
    whole, rest = divmod(n, 1000)
    digits = f"{rest:03d}".rstrip("0")
    return f"{whole}.{digits}" if digits else str(whole)


def quantity_text(quantity: int, unit: str) -> str:
    if unit == "kg":
        return f"{quantity} g" if quantity < 1000 else f"{_thousandths(quantity)} kg"
    return f"{_thousandths(quantity)} {'piece' if quantity <= 1000 else 'pieces'}"


def _subject(sheet: dict) -> str:
    variety = f', variety "{sheet["variety"]}"' if "variety" in sheet else ""
    return f'"{sheet["name"]}"{variety}'


def _details(sheet: dict) -> list[str]:
    out = []
    if "category" in sheet:
        out.append(f"category: {sheet['category']}")
    if "origin" in sheet:
        out.append(f"origin: {sheet['origin']}")
    if "labelWords" in sheet:
        out.append(f"characteristics: {', '.join(sheet['labelWords'])}")
    return out


def build_image_prompt(value: Any) -> str:
    """The prompt sent to the image provider, lines joined with ``\\n``."""
    c = canonical_image_input(value)
    if c["type"] == "product":
        extra = _details(c)
        lines = [PRODUCT_INTRO, f"Product: {_subject(c)}."]
        if extra:
            lines.append(f"Details (never written in the image): {'; '.join(extra)}.")
        lines += [
            f"Presentation: {PRODUCT_PRESENTATION[c['kind']]}",
            "Show only this product.",
            STYLE,
            RULES,
        ]
        return "\n".join(lines)
    lines = [BASKET_INTRO, BASKET_CONTENTS]
    for item in c["lines"]:
        extra = _details(item)
        more = f" ({'; '.join(extra)})" if extra else ""
        lines.append(
            f"- {quantity_text(item['quantity'], item['unit'])} of {_subject(item)}{more}: "
            f"{LINE_PRESENTATION[item['kind']]}."
        )
    lines += [BASKET_PRESENTATION, STYLE, RULES]
    return "\n".join(lines)


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def source_hash(value: Any) -> str:
    """SHA-256 hex of the canonical JSON of the canonical input."""
    return _sha256(canonical_json(canonical_image_input(value)))


def prompt_hash(prompt: str) -> str:
    """SHA-256 hex of the UTF-8 prompt."""
    return _sha256(prompt)
