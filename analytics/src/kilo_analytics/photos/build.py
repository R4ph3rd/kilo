"""Regenerate the product photos, the manifest and the `photo` field of both pilot datasets.

    cd analytics && uv run python -m kilo_analytics.photos.build            # photos + manifest + datasets
    uv run python -m kilo_analytics.photos.build --keys pomme-rouge,miel   # re-render some keys only
    uv run python -m kilo_analytics.photos.build --sheet-only              # contact sheet from existing files

Needs Node and the pre-installed Chromium (`require('playwright')`); no new dependency, no network.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from . import catalog

ROOT = Path(__file__).resolve().parents[3]  # analytics/
HERE = Path(__file__).resolve().parent
OUT = ROOT / "fixtures" / "product-photos"
SHEET = ROOT / "out" / "k-ana-011" / "contact-sheet.png"
SEED = 11
W, H = 800, 600


def render(keys: list[str] | None, sheet: Path | None) -> None:
    specs = catalog.finalize()
    with tempfile.TemporaryDirectory() as td:
        sp = Path(td) / "specs.json"
        sp.write_text(json.dumps(specs, ensure_ascii=False), encoding="utf-8")
        args = ["node", str(HERE / "render.mjs"), str(sp), str(OUT), str(SEED), ",".join(keys) if keys else "-"]
        if sheet:
            args.append(str(sheet))
        env = dict(os.environ, NODE_PATH=os.environ.get("NODE_PATH") or subprocess.run(["npm", "root", "-g"], capture_output=True, text=True).stdout.strip())
        subprocess.run(args, check=True, env=env)


def sheet_only(sheet: Path) -> None:
    keys = [s["key"] for s in catalog.SPECS]
    html_args = {"keys": keys}
    # reuse render.mjs sheet code through a tiny inline script
    script = f"""
import {{ createRequire }} from 'node:module'; import {{ readFileSync, mkdirSync }} from 'node:fs'; import {{ dirname, join }} from 'node:path';
const {{ chromium }} = createRequire(import.meta.url)('playwright'); const keys = {json.dumps(keys)}; const dir = {json.dumps(str(OUT / 'thumbs'))};
const cols = 10, cw = 240, ch = 196; const rows = Math.ceil(keys.length / cols);
const b = await chromium.launch(); const p = await b.newPage({{ viewport: {{ width: cols * (cw + 4), height: rows * (ch + 4) }} }});
await p.setContent('<body style="margin:0;background:#222;font:11px sans-serif;color:#ddd"><div style="display:grid;grid-template-columns:repeat(' + cols + ',' + cw + 'px);gap:4px">' + keys.map(k => '<div style="width:' + cw + 'px;height:' + ch + 'px"><img src="data:image/webp;base64,' + readFileSync(join(dir, k + '.webp')).toString('base64') + '" width="' + cw + '" height="180">' + k + '</div>').join('') + '</div></body>');
mkdirSync(dirname({json.dumps(str(sheet))}), {{ recursive: true }}); await p.screenshot({{ path: {json.dumps(str(sheet))}, fullPage: true }}); await b.close();
"""
    with tempfile.TemporaryDirectory() as td:
        f = Path(td) / "sheet.mjs"
        f.write_text(script)
        subprocess.run(["node", str(f)], check=True, env=dict(os.environ, NODE_PATH=subprocess.run(["npm", "root", "-g"], capture_output=True, text=True).stdout.strip()))


def write_manifest() -> dict:
    entries = []
    for s in catalog.SPECS:
        f = OUT / f"{s['key']}.webp"
        data = f.read_bytes()
        entries.append({"key": s["key"], "file": f"{s['key']}.webp", "thumb": f"thumbs/{s['key']}.webp", "alt": catalog.alt_text(s),
                        "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data), "width": W, "height": H,
                        "kind": s["kind"], "generator_version": catalog.GENERATOR_VERSION})
    man = {"generator_version": catalog.GENERATOR_VERSION, "seed": SEED, "synthetic": True,
           "note": "Procedurally rendered illustrations (Chromium canvas). Not photographs of real products. No brand, no third-party image.",
           "photos": entries}
    (OUT / "manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    return man


def update_datasets() -> dict:
    """Rewrite both pilot datasets (the `photo` field comes from storefront.py) and return the coverage report."""
    from .. import pilot
    report = {}
    keys = {s["key"] for s in catalog.SPECS}
    for path in pilot.write():
        ds = json.loads(path.read_text(encoding="utf-8"))
        by_ref = {p["ref"]: p for p in ds["products"]}
        how = [catalog.match(by_ref[sp["product"]]["name"], by_ref[sp["product"]]["category"])[1] for sp in ds["storefront"]["products"]]
        assert all(sp["photo"] in keys for sp in ds["storefront"]["products"])
        report[ds["kind"]] = {"products": len(by_ref), "online": sum(sp["online"] for sp in ds["storefront"]["products"]),
                              "keyword": how.count("keyword"), "category_fallback": how.count("category"),
                              "distinct_photos": len({sp["photo"] for sp in ds["storefront"]["products"]})}
    return report


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--keys", help="comma separated keys to re-render")
    ap.add_argument("--sheet-only", action="store_true")
    ap.add_argument("--no-datasets", action="store_true")
    a = ap.parse_args(argv)
    if a.sheet_only:
        sheet_only(SHEET)
        return 0
    OUT.mkdir(parents=True, exist_ok=True)
    keys = a.keys.split(",") if a.keys else None
    render(keys, None)
    sheet_only(SHEET)
    man = write_manifest()
    total = sum(e["bytes"] for e in man["photos"])
    print(f"{len(man['photos'])} photos, {total} bytes in total, max {max(e['bytes'] for e in man['photos'])}", file=sys.stderr)
    if not a.no_datasets:
        print(json.dumps(update_datasets(), indent=1), file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
