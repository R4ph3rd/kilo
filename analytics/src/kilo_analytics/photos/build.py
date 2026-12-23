"""Regenerate the produce images, the manifest, the contact sheet and the `photo` field of both pilot datasets (K-ANA-012).

    cd analytics && uv run python -m kilo_analytics.photos.build            # images + manifest + datasets + sheet
    uv run python -m kilo_analytics.photos.build --keys pomme-rouge,kiwi    # re-render some keys only
    uv run python -m kilo_analytics.photos.build --no-datasets              # skip rewriting the pilot files

Needs Node and the pre-installed Chromium (`require('playwright')`); no new dependency, no network.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

from . import catalog

ROOT = Path(__file__).resolve().parents[3]  # analytics/
HERE = Path(__file__).resolve().parent
OUT = ROOT / "fixtures" / "product-photos"
SHEET = ROOT / "out" / "k-ana-012" / "contact-sheet.png"
SIZE, THUMB = 600, 200


def node_env() -> dict:
    root = os.environ.get("NODE_PATH") or subprocess.run(["npm", "root", "-g"], capture_output=True, text=True).stdout.strip()
    return dict(os.environ, NODE_PATH=root)


def render(keys: list[str] | None, sheet: Path | None) -> None:
    args = ["node", str(HERE / "render.mjs"), str(OUT), ",".join(keys) if keys else "-"]
    if sheet:
        args.append(str(sheet))
    subprocess.run(args, check=True, env=node_env())


def write_manifest() -> dict:
    entries = []
    for key in catalog.KEYS:
        data = (OUT / f"{key}.webp").read_bytes()
        entries.append({"key": key, "file": f"{key}.webp", "thumb": f"thumbs/{key}.webp", "alt": catalog.alt_text(key),
                        "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data), "width": SIZE, "height": SIZE,
                        "kind": "produce", "generator_version": catalog.GENERATOR_VERSION})
    man = {"generator_version": catalog.GENERATOR_VERSION, "synthetic": True, "thumb_size": THUMB,
           "note": "Simple vector illustrations of fresh produce on a transparent background, drawn in SVG and rendered by Chromium. "
                   "Not photographs. No brand, no third-party image. Only fresh fruit, vegetables and herbs have an image.",
           "photos": entries}
    (OUT / "manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    return man


def coverage() -> dict:
    """Rewrite both pilot datasets (the `photo` field comes from storefront.py) and return the coverage report."""
    from .. import pilot
    keys = set(catalog.KEYS)
    report = {}
    for path in pilot.write():
        ds = json.loads(path.read_text(encoding="utf-8"))
        by_ref = {p["ref"]: p for p in ds["products"]}
        with_photo = [sp for sp in ds["storefront"]["products"] if "photo" in sp]
        produce = [p for p in ds["products"] if p["category"] in catalog.PRODUCE_CATEGORIES]
        assert all(sp["photo"] in keys for sp in with_photo)
        photo_refs = {sp["product"] for sp in with_photo}
        report[ds["kind"]] = {
            "products": len(by_ref), "produce_products": len(produce), "produce_with_key": len(photo_refs & {p["ref"] for p in produce}),
            "produce_without_key": sorted(p["name"] for p in produce if p["ref"] not in photo_refs),
            "non_produce_with_photo": sum(1 for r in photo_refs if by_ref[r]["category"] not in catalog.PRODUCE_CATEGORIES),
            "distinct_keys": len({sp["photo"] for sp in with_photo})}
    return report


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--keys", help="comma separated keys to re-render")
    ap.add_argument("--no-datasets", action="store_true")
    a = ap.parse_args(argv)
    OUT.mkdir(parents=True, exist_ok=True)
    keys = a.keys.split(",") if a.keys else None
    # the contact sheet always covers the full set: render everything unless only some keys are asked
    render(keys, SHEET if keys is None else None)
    man = write_manifest()
    total = sum(e["bytes"] for e in man["photos"])
    print(f"{len(man['photos'])} images, {total} bytes in total, max {max(e['bytes'] for e in man['photos'])}", file=sys.stderr)
    if not a.no_datasets:
        print(json.dumps(coverage(), indent=1, ensure_ascii=False), file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
