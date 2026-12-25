"""K-ANA-012: the Python reference against its fixture and the core reference hashes."""

import json

import pytest

from kilo_analytics import image_prompts as ip
from kilo_analytics import image_prompts_vectors as gen

DATA = json.loads(gen.FIXTURE.read_text(encoding="utf-8"))
CASES = {c["id"]: c for c in DATA["cases"]}


def test_coverage():
    assert len(CASES) == len(DATA["cases"]) >= 24
    inputs = [c["input"] for c in CASES.values()]
    assert {len(i["lines"]) for i in inputs if i["type"] == "basket"} == {1, 2, 3, 4, 5, 6}
    assert {i["kind"] for i in inputs if i["type"] == "product"} == set(ip.LINE_PRESENTATION)


@pytest.mark.parametrize("case", DATA["cases"], ids=lambda c: c["id"])
def test_case(case):
    value = case["input"]
    canonical = ip.canonical_json(ip.canonical_image_input(value))
    assert canonical == case["canonicalJson"]
    assert ip.build_image_prompt(value) == case["prompt"]
    assert ip.source_hash(value) == case["sourceHash"]
    assert ip.prompt_hash(case["prompt"]) == case["promptHash"]
    # The canonical form is a fixed point.
    assert ip.canonical_image_input(json.loads(canonical)) == json.loads(canonical)
    if "sameAs" in case:
        other = CASES[case["sameAs"]]
        for key in ("canonicalJson", "prompt", "sourceHash", "promptHash"):
            assert case[key] == other[key]


@pytest.mark.parametrize("case", DATA["errors"], ids=lambda c: c["id"])
def test_error(case):
    with pytest.raises(TypeError):
        ip.build_image_prompt(case["input"])


def test_core_reference_hashes():
    """Inline snapshots of packages/core/src/storefront/image-prompt.test.ts."""
    assert CASES["core-product"]["sourceHash"] == (
        "085c28ab5497414973e406131a6b71bbb93cee712905007478f2abdb2b750a02"
    )
    assert CASES["core-basket"]["sourceHash"] == (
        "d9edd6f2e7957c1564e7d26b012c36ce00f605cedf5163858c7cdcfc512f5425"
    )
    assert CASES["core-product"]["promptHash"] == (
        "3cf761e9913ecb41dfa1a2dd73b5fb3afb7fc623a7a7d9e2d45efde20849456c"
    )


@pytest.mark.parametrize(
    ("quantity", "unit", "text"),
    [
        (999, "kg", "999 g"),
        (1000, "kg", "1 kg"),
        (1250, "kg", "1.25 kg"),
        (1000, "piece", "1 piece"),
        (2000, "piece", "2 pieces"),
    ],
)
def test_quantity_text(quantity, unit, text):
    assert ip.quantity_text(quantity, unit) == text


def test_generated_files_are_current():
    assert gen.FIXTURE.read_text(encoding="utf-8") == gen.fixture_text()
    assert gen.REVIEW.read_text(encoding="utf-8") == gen.review_text()
    assert len(gen.review_items()) == gen.REVIEW_SIZE
