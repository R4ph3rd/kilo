"""K-ANA-011: product photo fixtures, manifest integrity and dataset links."""
import hashlib
import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

from kilo_analytics.photos import catalog

ROOT = Path(__file__).resolve().parents[1]
PH = ROOT / "fixtures" / "product-photos"
MAN = json.loads((PH / "manifest.json").read_text(encoding="utf-8"))


def test_manifest_integrity_and_budget():
    ph = MAN["photos"]
    assert 60 <= len(ph) <= 150 and len({e["key"] for e in ph}) == len(ph)
    assert {e["key"] for e in ph} == {s["key"] for s in catalog.SPECS}
    total = 0
    for e in ph:
        data = (PH / e["file"]).read_bytes()
        assert data[:4] == b"RIFF" and data[8:12] == b"WEBP", e["key"]
        assert hashlib.sha256(data).hexdigest() == e["sha256"] and len(data) == e["bytes"]
        assert len(data) <= 60_000, e["key"]
        assert (e["width"], e["height"]) == (800, 600) and e["alt"] and e["generator_version"]
        assert (PH / e["thumb"]).read_bytes()[8:12] == b"WEBP"
        total += len(data)
    assert total <= 6_000_000


@pytest.mark.parametrize("fname", ["pilot_bulk.json", "pilot_greengrocer.json"])
def test_every_product_has_a_matching_photo(fname):
    ds = json.loads((ROOT / "fixtures" / fname).read_text(encoding="utf-8"))
    keys = {e["key"] for e in MAN["photos"]}
    by_ref = {p["ref"]: p for p in ds["products"]}
    kw = 0
    for sp in ds["storefront"]["products"]:
        assert sp["photo"] in keys
        key, how = catalog.match(by_ref[sp["product"]]["name"], by_ref[sp["product"]]["category"])
        assert key == sp["photo"]
        kw += how == "keyword"
    assert kw / len(by_ref) >= 0.95


@pytest.mark.skipif(not (shutil.which("node") and shutil.which("npm")), reason="node missing")
def test_renderer_two_keys(tmp_path):
    root = subprocess.run(["npm", "root", "-g"], capture_output=True, text=True).stdout.strip()
    probe = subprocess.run(["node", "-e", "require('playwright')"], capture_output=True, env=dict(os.environ, NODE_PATH=root))
    if probe.returncode:
        pytest.skip("playwright/Chromium not available")
    specs = tmp_path / "s.json"
    specs.write_text(json.dumps(catalog.finalize()))
    out = tmp_path / "o"
    env = dict(os.environ, NODE_PATH=root)
    subprocess.run(["node", str(ROOT / "src/kilo_analytics/photos/render.mjs"), str(specs), str(out), "11", "pomme-rouge,miel"], check=True, env=env)
    for k in ("pomme-rouge", "miel"):
        d = (out / f"{k}.webp").read_bytes()
        assert d[8:12] == b"WEBP" and len(d) <= 60_000
        assert d == (PH / f"{k}.webp").read_bytes()  # deterministic
