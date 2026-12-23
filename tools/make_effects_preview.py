#!/usr/bin/env python3
"""Build the Phase-2 effects preview sheet: 7 elements x 5 types grid
on a dark background, composited from the processed transparent PNGs.
Output: docs/effects_preview_phase2.png
Usage: python3 tools/make_effects_preview.py"""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ELEMENTS = ["hydro", "electro", "pyro", "cryo", "geo", "light", "anemo"]
TYPES = ["idle_aura", "attack", "projectile", "impact", "special"]
CELL = 280
LABEL_W = 150
LABEL_H = 44
PAD = 10
BG = (13, 16, 24)

FONT_PATHS = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]


def load_font(size):
    for p in FONT_PATHS:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def main():
    W = LABEL_W + len(TYPES) * CELL + PAD * (len(TYPES) + 1)
    H = LABEL_H + len(ELEMENTS) * CELL + PAD * (len(ELEMENTS) + 1)
    sheet = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(sheet)
    f_type = load_font(26)
    f_elem = load_font(30)
    f_title = load_font(30)

    draw.text((PAD, 6), "PHASE 2 EFFECTS LIBRARY  35/35", fill=(255, 220, 130), font=f_title)
    for c, t in enumerate(TYPES):
        x = LABEL_W + PAD + c * (CELL + PAD) + CELL // 2
        draw.text((x, 10), t, fill=(210, 220, 240), font=f_type, anchor="mt")

    missing = []
    for r, el in enumerate(ELEMENTS):
        y0 = LABEL_H + PAD + r * (CELL + PAD)
        draw.text((PAD + 8, y0 + CELL // 2), el.upper(), fill=(255, 220, 130), font=f_elem, anchor="lm")
        for c, t in enumerate(TYPES):
            x0 = LABEL_W + PAD + c * (CELL + PAD)
            # cell backdrop
            draw.rounded_rectangle([x0, y0, x0 + CELL, y0 + CELL], 10, outline=(55, 62, 80), width=2)
            path = os.path.join(ROOT, "assets", "effects", el, f"{el}_{t}.png")
            if not os.path.exists(path):
                missing.append(path)
                continue
            im = Image.open(path).convert("RGBA")
            im.thumbnail((CELL - 24, CELL - 24), Image.LANCZOS)
            px = x0 + (CELL - im.width) // 2
            py = y0 + (CELL - im.height) // 2
            sheet.paste(im, (px, py), im)

    out = os.path.join(ROOT, "docs", "effects_preview_phase2.png")
    sheet.save(out, optimize=True)
    print(f"OK {out} {sheet.width}x{sheet.height}")
    if missing:
        print("MISSING:", *missing, sep="\n  ")


if __name__ == "__main__":
    main()
