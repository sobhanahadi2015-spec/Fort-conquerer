#!/usr/bin/env python3
"""Fantasy Realms - standard character presentation sheets (design review).

Composes, per prototype character: concept art (three-quarter), battle
sprite (side view, transparent PNG on a dark stage), elemental variants
(if already generated), colour palette, weapon/equipment notes and a
relative-size bar. Re-running picks up newly generated variants.

Usage: python3 tools/make_character_sheets.py
Requires: Pillow only.
"""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_R = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
BG = (18, 22, 38)
PANEL = (32, 40, 66)
INK = (232, 237, 255)
MUT = (170, 180, 210)
GOLD = (255, 204, 77)

CHARS = [
    {
        "id": "slime", "name": "GEL LUMI", "fa": "ژل‌لومی",
        "category": "Mini Monster",
        "concept": "assets/concept_art/slime_base_concept.png",
        "battle": "assets/characters/mini_monsters/slime_base.png",
        "variants": [("FIRE", "assets/characters/mini_monsters/slime_fire.png"),
                     ("ICE", "assets/characters/mini_monsters/slime_ice.png")],
        "palette": ["#2fbfae", "#7fe7d2", "#ffb02e", "#5d7a52", "#1c6f66"],
        "notes": ["Weapon: body-slam + splash puddle",
                  "Signature: one huge amber eye, rock crown",
                  "Base element: Nature/Water gel"],
        "size": 0.45, "size_label": "Height 0.45 (mushroom = 1.0)",
    },
    {
        "id": "mushroom_warrior", "name": "MORI", "fa": "موری",
        "category": "Infantry",
        "concept": "assets/concept_art/mushroom_warrior_base_concept.png",
        "battle": "assets/characters/infantry/mushroom_warrior_base.png",
        "variants": [("NATURE", "assets/characters/infantry/mushroom_nature.png"),
                     ("SHADOW", "assets/characters/infantry/mushroom_shadow.png")],
        "palette": ["#d84b2d", "#f2e3c8", "#5d7a3a", "#7a4b26", "#2e4a22"],
        "notes": ["Weapon: acorn club (strike) + carved leaf shield (block)",
                  "Signature: spotted cap, leaf armor, moss boots",
                  "Base element: Earth/Nature infantry"],
        "size": 1.0, "size_label": "Height 1.0 (reference)",
    },
    {
        "id": "shadow_knight", "name": "KAELVOR", "fa": "شوالیه سایه",
        "category": "Giant Infantry (Boss class)",
        "concept": "assets/concept_art/shadow_knight_base_concept.png",
        "battle": "assets/characters/infantry/shadow_knight_base.png",
        "variants": [("LIGHTNING", "assets/characters/infantry/shadow_knight_lightning.png"),
                     ("LIGHT", "assets/characters/infantry/shadow_knight_light.png")],
        "palette": ["#1b1e28", "#3a3f52", "#9b4dff", "#5b3a8c", "#0c0d13"],
        "notes": ["Weapon: colossal greatsword, energy-veined blade",
                  "Signature: horned helm, glowing eye slit, cape",
                  "Base element: Shadow"],
        "size": 1.9, "size_label": "Height 1.9 (giant)",
    },
    {
        "id": "wolf", "name": "SILVANE", "fa": "سیلوین",
        "category": "Animal (Cavalry-speed)",
        "concept": "assets/concept_art/wolf_base_concept.png",
        "battle": "assets/characters/animals/wolf_base.png",
        "variants": [("FIRE", "assets/characters/animals/wolf_fire.png"),
                     ("ICE", "assets/characters/animals/wolf_ice.png")],
        "palette": ["#9aa3ad", "#d7dde3", "#29d8d2", "#545c66", "#e07b24"],
        "notes": ["Weapon: bite/gallop charge (speed unit)",
                  "Signature: cyan runes, forehead diamond, teal tail",
                  "Base element: Arcane-tinted wild beast"],
        "size": 1.15, "size_label": "Length 1.15 (quadruped)",
    },
]


def font(sz, bold=False):
    return ImageFont.truetype(FONT_B if bold else FONT_R, sz)


def fit(img, box_w, box_h):
    im = img.copy()
    im.thumbnail((box_w, box_h), Image.LANCZOS)
    return im


def paste_centered(sheet, img, cx, cy, ground=False):
    x = cx - img.width // 2
    y = cy - img.height if ground else cy - img.height // 2
    if img.mode == "RGBA":
        sheet.paste(img, (x, y), img)
    else:
        sheet.paste(img, (x, y))


def make_sheet(c):
    W, H = 1400, 1750
    s = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(s)
    # header
    d.text((50, 36), c["name"], fill=GOLD, font=font(64, True))
    d.text((50, 112), c["category"], fill=INK, font=font(30, True))
    d.line([(50, 165), (W - 50, 165)], fill=GOLD, width=4)

    # concept panel (three-quarter)
    d.rectangle([50, 190, 690, 860], fill=PANEL)
    d.text((70, 206), "CONCEPT - THREE-QUARTER / FRONT", fill=MUT, font=font(24, True))
    concept = Image.open(os.path.join(ROOT, c["concept"])).convert("RGB")
    paste_centered(s, fit(concept, 560, 560), 370, 555)

    # battle panel (side view on dark stage + ground line)
    d.rectangle([710, 190, 1350, 860], fill=PANEL)
    d.text((730, 206), "BATTLE SPRITE - SIDE VIEW (faces right)", fill=MUT, font=font(24, True))
    d.line([(750, 770), (1310, 770)], fill=(255, 255, 255), width=3)
    battle = Image.open(os.path.join(ROOT, c["battle"])).convert("RGBA")
    paste_centered(s, fit(battle, 580, 520), 1030, 770, ground=True)

    # elemental variants strip
    y0 = 890
    d.text((50, y0), "ELEMENTAL VARIANTS (same silhouette, new materials)", fill=MUT, font=font(24, True))
    for i, (label, path) in enumerate(c["variants"]):
        x0 = 50 + i * 660
        d.rectangle([x0, y0 + 40, x0 + 620, y0 + 480], fill=PANEL)
        d.text((x0 + 20, y0 + 56), label, fill=GOLD, font=font(28, True))
        full = os.path.join(ROOT, path)
        if os.path.exists(full):
            v = Image.open(full).convert("RGBA")
            paste_centered(s, fit(v, 560, 330), x0 + 310, y0 + 430, ground=True)
            d.line([(x0 + 30, y0 + 432), (x0 + 590, y0 + 432)], fill=(255, 255, 255), width=2)
        else:
            d.text((x0 + 20, y0 + 250), "pending next generation round", fill=MUT, font=font(26))

    # palette
    py = 1410
    d.text((50, py), "PALETTE", fill=MUT, font=font(24, True))
    for i, hexcol in enumerate(c["palette"]):
        col = tuple(int(hexcol[j:j + 2], 16) for j in (1, 3, 5))
        x0 = 50 + i * 110
        d.rectangle([x0, py + 40, x0 + 90, py + 130], fill=col, outline=(255, 255, 255))
        d.text((x0, py + 138), hexcol, fill=INK, font=font(19))

    # notes + size bar
    ny = 1410
    d.text((660, ny), "NOTES", fill=MUT, font=font(24, True))
    for i, line in enumerate(c["notes"]):
        d.text((660, ny + 42 + i * 36), "- " + line, fill=INK, font=font(21))
    sy = ny + 180
    d.text((50, sy), "RELATIVE SIZE: " + c["size_label"], fill=MUT, font=font(24, True))
    d.rectangle([50, sy + 40, 50 + int(900 * c["size"] / 1.9), sy + 72], fill=GOLD)
    d.rectangle([50, sy + 40, 950, sy + 72], outline=(255, 255, 255))
    d.text((50, sy + 88), "Silhouette & proportions are locked across variants. Front-view panel uses the concept render until dedicated turn-arounds are produced.",
           fill=MUT, font=font(20))
    out = os.path.join(ROOT, "assets/character_sheets", c["id"] + "_sheet.png")
    s.save(out)
    print("OK", out)


def main():
    for c in CHARS:
        make_sheet(c)


if __name__ == "__main__":
    main()
