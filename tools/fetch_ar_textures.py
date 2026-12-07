#!/usr/bin/env python3
"""Download the CC0 PBR textures used by the CHRONOS AR dioramas.

Source: Poly Haven (https://polyhaven.com), all assets are CC0.
The 1K JPGs are downscaled to 512 px to keep the AR/USDZ payload small.

    python3 tools/fetch_ar_textures.py

Output: ar/assets/textures/<asset>/{diffuse,normal,roughness}.jpg
"""

from __future__ import annotations

import json
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "ar" / "assets" / "textures"

ASSETS = {
    "medieval_blocks_05": {
        "label": "Medieval Blocks 05",
        "author": "Rob Tuytel",
        "maps": {"diffuse": "Diffuse", "normal": "nor_gl", "roughness": "Rough"},
    },
    "castle_wall_varriation": {
        "label": "Castle Wall Variation",
        "author": "Rob Tuytel",
        "maps": {"diffuse": "Diffuse", "normal": "nor_gl", "roughness": "Rough"},
    },
    "cobblestone_square": {
        "label": "Cobblestone Square",
        "author": "Rob Tuytel",
        "maps": {"diffuse": "Diffuse", "normal": "nor_gl", "roughness": "Rough"},
    },
    "brown_planks_07": {
        "label": "Brown Planks 07",
        "author": "Rob Tuytel",
        "maps": {"diffuse": "Diffuse", "normal": "nor_gl", "roughness": "Rough"},
    },
    "old_planks_02": {
        "label": "Old Planks 02",
        "author": "Rob Tuytel",
        "maps": {"diffuse": "Diffuse", "normal": "nor_gl", "roughness": "Rough"},
    },
    "clay_roof_tiles_02": {
        "label": "Clay Roof Tiles 02",
        "author": "Amal Kumar",
        "maps": {"diffuse": "Diffuse", "normal": "nor_gl", "roughness": "Rough"},
    },
    "grey_roof_tiles": {
        "label": "Grey Roof Tiles",
        "author": "Rob Tuytel",
        "maps": {"diffuse": "Diffuse", "normal": "nor_gl", "roughness": "Rough"},
    },
    "clay_plaster": {
        "label": "Clay Plaster",
        "author": "Amal Kumar",
        "maps": {"diffuse": "Diffuse", "normal": "nor_gl", "roughness": "Rough"},
    },
    "grass_ground": {
        "label": "Grass Ground",
        "author": "Charlotte Baglioni",
        "maps": {"diffuse": "Diffuse", "normal": "nor_gl", "roughness": "Rough"},
    },
    "snow_02": {
        "label": "Snow 02",
        "author": "Rob Tuytel",
        "maps": {"diffuse": "Diffuse", "normal": "nor_gl", "roughness": "Rough"},
    },
}

HEADERS = {
    "User-Agent": "Mozilla/5.0 (CHRONOS AR asset fetcher)",
    "Referer": "https://polyhaven.com/",
}
MAX_SIZE = 256
QUALITY = 84


def fetch_json(url: str) -> dict:
    request = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    attribution = [
        "# CHRONOS AR textures",
        "",
        "All textures are from [Poly Haven](https://polyhaven.com) and are",
        "released under **CC0**. They were downscaled to 512 px for the AR",
        "diorama and the USDZ export.",
        "",
        "| Local asset | Poly Haven asset | Author |",
        "| --- | --- | --- |",
    ]

    for asset, info in ASSETS.items():
        print(f"== {asset}")
        files = fetch_json(f"https://api.polyhaven.com/files/{asset}")
        target_dir = OUT / asset
        target_dir.mkdir(parents=True, exist_ok=True)

        for local_name, api_name in info["maps"].items():
            entry = files[api_name]["1k"]["jpg"]
            url = entry["url"]
            print(f"  {local_name}: {url.rsplit('/', 1)[-1]}")
            request = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(request, timeout=60) as response:
                data = response.read()
            tmp = target_dir / f".{local_name}.jpg"
            tmp.write_bytes(data)
            image = Image.open(tmp).convert("RGB")
            image.thumbnail((MAX_SIZE, MAX_SIZE), Image.LANCZOS)
            image.save(target_dir / f"{local_name}.jpg", quality=QUALITY, optimize=True)
            tmp.unlink()

        attribution.append(
            f"| `{asset}` | [{info['label']}](https://polyhaven.com/a/{asset}) | {info['author']} |"
        )

    (OUT / "README.md").write_text("\n".join(attribution) + "\n", encoding="utf-8")
    print(f"\nWrote {OUT}")


if __name__ == "__main__":
    main()
