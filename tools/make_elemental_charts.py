#!/usr/bin/env python3
"""Phase 2 elemental charts: one 3x2 chart per approved prototype creature
showing its seven canonical elemental forms (HYDRO/ELECTRO/PYRO/CRYO/GEO/LIGHT/ANEMO).
Missing forms (next generation rounds) are shown as explicit PENDING boxes
- never as placeholder artwork. Legacy prototype names map to canonical
ones here (fire->pyro, ice->cryo, lightning->electro)."""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FR = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
ELEMENTS = ["HYDRO", "ELECTRO", "PYRO", "CRYO", "GEO", "LIGHT", "ANEMO"]
EL_COLOR = {
    "HYDRO": (46, 155, 255), "ELECTRO": (155, 77, 255), "PYRO": (255, 106, 42),
    "CRYO": (143, 227, 255), "GEO": (255, 193, 77), "LIGHT": (255, 233, 168),
    "ANEMO": (45, 212, 191),
}
CREATURES = [
    ("GEL LUMI - Slime", "assets/characters/mini_monsters", "slime"),
    ("MORI - Mushroom Warrior", "assets/characters/infantry", "mushroom"),
    ("KAELVOR - Shadow Knight", "assets/characters/infantry", "shadow_knight"),
    ("SILVANE - Wolf", "assets/characters/animals", "wolf"),
    ("ASTRAK - Giant Robot", "assets/characters/infantry/robots", "giant_robot"),
    ("GORVAN - Minotaur", "assets/characters/infantry/minotaurs", "minotaur"),
    ("Giant Crab", "assets/characters/animals/giant_crabs", "giant_crab"),
    ("DRAGOSH - Orc", "assets/characters/infantry/orcs", "orc"),
    ("KAGE - Ninja", "assets/characters/infantry/ninjas", "ninja"),
    ("ELARA - Elven Mage", "assets/characters/mages/elven", "elven_mage"),
    ("OSRIC - Human Mage", "assets/characters/mages/human", "human_mage"),
]


def font(sz, bold=False):
    return ImageFont.truetype(FB if bold else FR, sz)


def make_chart(title, folder, prefix):
    W, H = 1500, 1520
    s = Image.new("RGB", (W, H), (18, 22, 38))
    d = ImageDraw.Draw(s)
    d.text((40, 26), title, fill=(255, 204, 77), font=font(44, True))
    d.text((40, 86), "Seven-element forms - same identity, real material transformation (base form is the neutral reference)",
           fill=(170, 180, 210), font=font(22))
    cw, ch = 460, 420
    for i, el in enumerate(ELEMENTS):
        cx = 30 + (i % 3) * (cw + 20)
        cy = 140 + (i // 3) * (ch + 20)
        d.rectangle([cx, cy, cx + cw, cy + ch], fill=(32, 40, 66))
        d.rectangle([cx, cy, cx + cw, cy + 6], fill=EL_COLOR[el])
        d.text((cx + 18, cy + 16), el, fill=EL_COLOR[el], font=font(30, True))
        path = os.path.join(ROOT, folder, f"{prefix}_{el.lower()}.png")
        ground = cy + ch - 36
        d.line([(cx + 24, ground), (cx + cw - 24, ground)], fill=(255, 255, 255), width=2)
        if os.path.exists(path):
            im = Image.open(path).convert("RGBA")
            im.thumbnail((cw - 70, ch - 120), Image.LANCZOS)
            s.paste(im, (cx + (cw - im.width) // 2, ground - im.height), im)
        else:
            d.text((cx + 18, cy + 200), "PENDING", fill=(255, 140, 140), font=font(34, True))
            d.text((cx + 18, cy + 246), "next generation round", fill=(170, 180, 210), font=font(20))
    d.text((40, H - 38), "Legacy prototype files (fire/ice/lightning) are preserved untouched; canonical Phase-2 names are used here.",
           fill=(170, 180, 210), font=font(19))
    out = os.path.join(ROOT, "assets/character_sheets", f"{prefix}_elemental_chart.png")
    s.save(out)
    done = sum(os.path.exists(os.path.join(ROOT, folder, f"{prefix}_{el.lower()}.png")) for el in ELEMENTS)
    print(f"OK {out}  ({done}/7 elements)")


for t, f, p in CREATURES:
    make_chart(t, f, p)
