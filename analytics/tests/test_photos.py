"""K-ANA-012: produce image fixtures (transparent WebP), manifest integrity and dataset links."""
import hashlib
import json
import os
import shutil
import struct
import subprocess
from pathlib import Path

import pytest

from kilo_analytics.photos import catalog

ROOT = Path(__file__).resolve().parents[1]
PH = ROOT / "fixtures" / "product-photos"
MAN = json.loads((PH / "manifest.json").read_text(encoding="utf-8"))
DATASETS = ["pilot_bulk.json", "pilot_greengrocer.json"]


def webp_info(data: bytes) -> dict:
    """Minimal RIFF/WebP parser: size, VP8X alpha flag, chunk names."""
    assert data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    assert struct.unpack("<I", data[4:8])[0] == len(data) - 8
    chunks, pos = {}, 12
    while pos < len(data):
        name, size = data[pos:pos + 4], struct.unpack("<I", data[pos + 4:pos + 8])[0]
        chunks[name.decode()] = data[pos + 8:pos + 8 + size]
        pos += 8 + size + (size & 1)
    vp8x = chunks["VP8X"]
    return {"alpha_flag": bool(vp8x[0] & 0x10), "w": int.from_bytes(vp8x[4:7], "little") + 1, "h": int.from_bytes(vp8x[7:10], "little") + 1, "chunks": set(chunks)}


def test_manifest_integrity_and_budget():
    ph = MAN["photos"]
    assert MAN["generator_version"] == "k-ana-012/1.0" and MAN["synthetic"] is True
    assert [e["key"] for e in ph] == catalog.KEYS and len(ph) >= 45
    files = {p.name for p in PH.glob("*.webp")}
    assert files == {e["file"] for e in ph}, "no file outside the manifest"
    assert {p.name for p in (PH / "thumbs").glob("*")} == {e["file"] for e in ph}
    assert {p.name for p in PH.iterdir()} == files | {"thumbs", "manifest.json"}
    total = 0
    for e in ph:
        data = (PH / e["file"]).read_bytes()
        assert hashlib.sha256(data).hexdigest() == e["sha256"] and len(data) == e["bytes"]
        assert len(data) <= 60_000, e["key"]
        assert (e["width"], e["height"]) == (600, 600) and e["kind"] == "produce" and e["generator_version"] == "k-ana-012/1.0"
        assert e["alt"] == f"{catalog.LABELS[e['key']]}, illustration"
        total += len(data)
    assert total <= 3_000_000


def test_alpha_channel_and_dimensions():
    for e in MAN["photos"]:
        full, thumb = webp_info((PH / e["file"]).read_bytes()), webp_info((PH / e["thumb"]).read_bytes())
        assert (full["w"], full["h"]) == (600, 600) and (thumb["w"], thumb["h"]) == (200, 200), e["key"]
        assert full["alpha_flag"] and "ALPH" in full["chunks"], e["key"]
        assert thumb["alpha_flag"] and "ALPH" in thumb["chunks"], e["key"]


def _chromium_env():
    if not (shutil.which("node") and shutil.which("npm")):
        pytest.skip("node missing")
    env = dict(os.environ, NODE_PATH=os.environ.get("NODE_PATH") or subprocess.run(["npm", "root", "-g"], capture_output=True, text=True).stdout.strip())
    if subprocess.run(["node", "-e", "require('playwright')"], capture_output=True, env=env).returncode:
        pytest.skip("playwright/Chromium not available")
    return env


def test_corners_are_fully_transparent_in_every_file():
    """Decodes every file in Chromium and checks the four corners and the subject coverage."""
    env = _chromium_env()
    js = """
const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const p = await b.newPage(); const out = {};
for (const f of JSON.parse(process.argv[1])) { out[f[0]] = await p.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode();
 const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, w = c.width, h = c.height;
 let x0 = w, y0 = h, x1 = 0, y1 = 0; for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) if (d[(y * w + xx) * 4 + 3] > 8) { x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
 return { corners: [0, w - 1, (h - 1) * w, h * w - 1].map((k) => d[k * 4 + 3]), w, h, bw: x1 - x0 + 1, bh: y1 - y0 + 1 }; }, 'data:image/webp;base64,' + fs.readFileSync(f[1]).toString('base64')); }
console.log(JSON.stringify(out)); await b.close(); })();
"""
    files = [[e["key"], str(PH / e["file"])] for e in MAN["photos"]] + [[e["key"] + ":thumb", str(PH / e["thumb"])] for e in MAN["photos"]]
    res = json.loads(subprocess.run(["node", "-e", js, json.dumps(files)], capture_output=True, text=True, check=True, env=env).stdout)
    for k, r in res.items():
        assert r["corners"] == [0, 0, 0, 0], k
        side = max(r["bw"], r["bh"]) / r["w"]
        assert 0.77 <= side <= 0.82, (k, side)  # the subject fills about 80 % of the square


@pytest.mark.parametrize("fname", DATASETS)
def test_photo_keys_are_produce_only(fname):
    ds = json.loads((ROOT / "fixtures" / fname).read_text(encoding="utf-8"))
    keys = {e["key"] for e in MAN["photos"]}
    by_ref = {p["ref"]: p for p in ds["products"]}
    for sp in ds["storefront"]["products"]:
        p = by_ref[sp["product"]]
        if "photo" in sp:
            assert sp["photo"] in keys
            assert p["category"] in catalog.PRODUCE_CATEGORIES, f"non-produce product with a photo: {p['name']}"
            assert catalog.match(p["name"], p["category"]) == sp["photo"]
        else:
            assert catalog.match(p["name"], p["category"]) is None, f"produce without key: {p['name']}"


def test_coverage_report():
    ds = json.loads((ROOT / "fixtures" / "pilot_greengrocer.json").read_text(encoding="utf-8"))
    produce = [p for p in ds["products"] if p["category"] in catalog.PRODUCE_CATEGORIES]
    with_photo = {sp["product"] for sp in ds["storefront"]["products"] if "photo" in sp}
    assert len(produce) == 96 and {p["ref"] for p in produce} == with_photo
    bulk = json.loads((ROOT / "fixtures" / "pilot_bulk.json").read_text(encoding="utf-8"))
    assert not any("photo" in sp for sp in bulk["storefront"]["products"])


def test_matching_ignores_non_produce_names():
    assert catalog.match("Abricots secs", "fruits_secs") is None
    assert catalog.match("Jus d'orange", "boissons") is None
    assert catalog.match("Pommes Gala bio", "fruits") == "pomme-rouge"
    assert catalog.match("Salade batavia bio (botte)", "salades_herbes") == "salade"


def test_renderer_two_keys(tmp_path):
    env = _chromium_env()
    out = tmp_path / "o"
    subprocess.run(["node", str(ROOT / "src/kilo_analytics/photos/render.mjs"), str(out), "pomme-rouge,carotte"], check=True, env=env, capture_output=True)
    for k in ("pomme-rouge", "carotte"):
        d = (out / f"{k}.webp").read_bytes()
        info = webp_info(d)
        assert info["alpha_flag"] and (info["w"], info["h"]) == (600, 600) and len(d) <= 60_000
        assert d == (PH / f"{k}.webp").read_bytes()  # deterministic on the same Chromium build
