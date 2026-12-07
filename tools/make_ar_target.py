#!/usr/bin/env python3
"""Generate the printable CHRONOS AR target card.

MindAR tracks image features, not a printed marker.  The design therefore uses
large, high-contrast shapes, bold type and a dense data block instead of thin
gold lines on a dark background.

Run:
    python3 tools/make_ar_target.py
Output:
    ar/targets/chronos-target.png
"""

from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "ar" / "targets" / "chronos-target.png"
SIZE = 1024

CREAM = (244, 234, 212)
CREAM_2 = (232, 219, 191)
NAVY = (10, 18, 30)
NAVY_2 = (19, 32, 49)
GOLD = (190, 132, 42)
GOLD_LIGHT = (222, 170, 74)
TEAL = (42, 111, 112)
INK = (8, 12, 18)

FONT_SERIF = "/System/Library/Fonts/Supplemental/Georgia.ttf"
FONT_SERIF_BOLD = "/System/Library/Fonts/Supplemental/Georgia Bold.ttf"


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default()


def text_centered(draw: ImageDraw.ImageDraw, text: str, y: int, fnt, fill, spacing: int = 0) -> None:
    if spacing:
        widths = [draw.textlength(ch, font=fnt) for ch in text]
        total = sum(widths) + spacing * (len(text) - 1)
        x = (SIZE - total) / 2
        for ch, width in zip(text, widths):
            draw.text((x, y), ch, font=fnt, fill=fill)
            x += width + spacing
    else:
        width = draw.textlength(text, font=fnt)
        draw.text(((SIZE - width) / 2, y), text, font=fnt, fill=fill)


def data_block(draw: ImageDraw.ImageDraw, x: int, y: int, cells: int, cell: int, seed: int) -> None:
    rng = random.Random(seed)
    for row in range(cells):
        for col in range(cells):
            dark = rng.random() > 0.48
            if row in (0, cells - 1) or col in (0, cells - 1):
                dark = (row + col) % 3 != 0
            fill = NAVY if dark else CREAM
            draw.rectangle(
                (x + col * cell, y + row * cell,
                 x + (col + 1) * cell - 1, y + (row + 1) * cell - 1),
                fill=fill,
            )
    draw.rectangle((x - 4, y - 4, x + cells * cell + 3, y + cells * cell + 3), outline=GOLD, width=3)


def main() -> None:
    random.seed(25)
    OUT.parent.mkdir(parents=True, exist_ok=True)

    image = Image.new("RGB", (SIZE, SIZE), CREAM)
    draw = ImageDraw.Draw(image)

    # Warm paper texture: small, low-contrast speckles keep the print from
    # looking like a flat vector while remaining easy to detect.
    for _ in range(2200):
        x = random.randrange(24, SIZE - 24)
        y = random.randrange(24, SIZE - 24)
        c = random.choice([(228, 215, 188), (250, 242, 222), (218, 204, 177)])
        draw.point((x, y), fill=c)

    # Bold border.
    draw.rectangle((16, 16, SIZE - 16, SIZE - 16), outline=NAVY, width=12)
    draw.rectangle((36, 36, SIZE - 36, SIZE - 36), outline=GOLD, width=3)
    draw.rectangle((48, 48, SIZE - 48, SIZE - 48), outline=NAVY, width=2)
    for cx, cy, sx, sy in [
        (16, 16, 1, 1), (SIZE - 16, 16, -1, 1),
        (16, SIZE - 16, 1, -1), (SIZE - 16, SIZE - 16, -1, -1),
    ]:
        draw.line((cx, cy, cx + sx * 90, cy), fill=GOLD, width=10)
        draw.line((cx, cy, cx, cy + sy * 90), fill=GOLD, width=10)
        draw.rectangle(
            (min(cx, cx + sx * 90) - 6, min(cy, cy + sy * 90) - 6,
             max(cx, cx + sx * 90) + 6, max(cy, cy + sy * 90) + 6),
            outline=NAVY, width=3,
        )

    # Header.
    text_centered(draw, "CHRONOS", 74, font(FONT_SERIF_BOLD, 110), NAVY, spacing=4)
    text_centered(draw, "AR · PATRIMONIU AUGMENTAT", 198, font(FONT_SERIF_BOLD, 23), GOLD, spacing=3)

    # Large high-contrast emblem.
    cx, cy = 512, 520
    draw.ellipse((cx - 262, cy - 262, cx + 262, cy + 262), fill=NAVY)
    draw.ellipse((cx - 246, cy - 246, cx + 246, cy + 246), outline=CREAM, width=6)
    draw.ellipse((cx - 224, cy - 224, cx + 224, cy + 224), outline=GOLD_LIGHT, width=4)

    # Thick radial spokes: strong corners for the detector.
    for i in range(24):
        angle = math.radians(i * 15)
        r1, r2 = 168, 218
        width = 9 if i % 2 == 0 else 4
        draw.line(
            (cx + math.cos(angle) * r1, cy + math.sin(angle) * r1,
             cx + math.cos(angle) * r2, cy + math.sin(angle) * r2),
            fill=CREAM if i % 2 == 0 else GOLD_LIGHT, width=width,
        )

    # Concentric rings.
    for radius, width, color in [
        (150, 8, GOLD_LIGHT), (132, 4, CREAM), (118, 2, TEAL),
    ]:
        draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), outline=color, width=width)

    # Dacian columns around the emblem.
    for i in range(8):
        angle = math.radians(i * 45 + 22.5)
        r = 102
        x = cx + math.cos(angle) * r
        y = cy + math.sin(angle) * r
        draw.rectangle((x - 8, y - 30, x + 8, y + 30), fill=CREAM, outline=GOLD, width=2)
        draw.rectangle((x - 15, y - 34, x + 15, y - 27), fill=GOLD_LIGHT)
        draw.rectangle((x - 15, y + 27, x + 15, y + 34), fill=GOLD_LIGHT)

    # Hourglass / sun symbol.
    draw.ellipse((cx - 74, cy - 74, cx + 74, cy + 74), fill=CREAM, outline=GOLD, width=6)
    draw.polygon([(cx - 46, cy - 54), (cx + 46, cy - 54), (cx, cy)], fill=NAVY)
    draw.polygon([(cx - 46, cy + 54), (cx + 46, cy + 54), (cx, cy)], fill=NAVY)
    draw.ellipse((cx - 10, cy - 10, cx + 10, cy + 10), fill=GOLD)
    for i in range(12):
        angle = math.radians(i * 30)
        x1, y1 = cx + math.cos(angle) * 66, cy + math.sin(angle) * 66
        x2, y2 = cx + math.cos(angle) * 86, cy + math.sin(angle) * 86
        draw.line((x1, y1, x2, y2), fill=CREAM, width=4)

    # Unique data blocks. One large block on the lower left, one smaller on the
    # upper right: asymmetric, high-frequency, and visually part of the design.
    data_block(draw, 82, 742, 18, 10, seed=7)
    data_block(draw, 790, 640, 10, 9, seed=19)

    # Footer typography.
    draw.text((512, 850), "DACIA · BRAȘOV", font=font(FONT_SERIF_BOLD, 38), fill=NAVY, anchor="ma")
    text_centered(draw, "CARD AR · ÎNDREAPTĂ CAMERA SPRE EL", 912, font(FONT_SERIF_BOLD, 19), GOLD, spacing=2)
    text_centered(draw, "CHRONOS · 25h@USV", 952, font(FONT_SERIF, 15), (92, 94, 96), spacing=2)

    # Small print-scale guide (the print page also has a 100 mm ruler).
    draw.line((512 - 110, 986, 512 + 110, 986), fill=NAVY, width=2)
    for x in range(-110, 111, 10):
        height = 9 if x % 50 == 0 else 4
        draw.line((512 + x, 986 - height, 512 + x, 986), fill=NAVY, width=2)

    image.save(OUT, optimize=True)
    print(f"wrote {OUT} ({image.width}x{image.height})")


if __name__ == "__main__":
    main()
