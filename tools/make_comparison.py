#!/usr/bin/env python3
"""Stage-7 visual comparison: OLD procedural circles (faithful redrawing
of the previous drawCreature style) vs NEW Fantasy Realms PNG sprites,
shown at small mobile-comparable sizes."""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 26)
S = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 20)
W, H = 1400, 820
im = Image.new("RGB", (W, H), (20, 24, 40))
d = ImageDraw.Draw(im)
d.text((40, 24), "BEFORE - old procedural style", fill=(255, 140, 140), font=B)
d.text((730, 24), "AFTER - Fantasy Realms sprites", fill=(140, 255, 170), font=B)
d.line([(700, 0), (700, H)], fill=(255, 255, 255), width=3)
rows = [("slime", "#7ed957", "assets/characters/mini_monsters/slime_base.png", 14),
        ("wolf", "#cfcfcf", "assets/characters/animals/wolf_base.png", 14),
        ("goblin", "#4caf50", "assets/characters/infantry/mushroom_warrior_base.png", 16),
        ("ogre (boss)", "#5b8def", "assets/characters/infantry/shadow_knight_base.png", 21)]
for i, (name, col, path, r) in enumerate(rows):
    cy = 130 + i * 175
    R = r * 2
    cx = 260
    d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=col, outline=(255, 255, 255), width=3)
    for ex in (-0.22, 0.22):
        d.ellipse([cx + ex * R - R * 0.2, cy - R * 0.35, cx + ex * R + R * 0.2, cy + R * 0.05], fill=(255, 255, 255))
        d.ellipse([cx + ex * R - R * 0.1, cy - R * 0.25, cx + ex * R + R * 0.1, cy + R * 0.05], fill=(0, 0, 0))
    d.arc([cx - R * 0.3, cy, cx + R * 0.3, cy + R * 0.6], start=20, end=160, fill=(0, 0, 0), width=3)
    d.text((cx - 70, cy + R + 12), name, fill=(220, 225, 255), font=S)
    sp = Image.open(os.path.join(ROOT, path)).convert("RGBA")
    if "wolf" in name:
        tw = r * 12
        th = int(tw * sp.height / sp.width)
    else:
        th = int(r * 6.0)
        tw = int(th * sp.width / sp.height)
    sp2 = sp.resize((tw, th), Image.LANCZOS)
    x = 1000 - sp2.width // 2
    y = cy + 60 - sp2.height
    im.paste(sp2, (x, y), sp2)
    d.line([(880, cy + 60), (1120, cy + 60)], fill=(255, 255, 255), width=2)
    d.text((x - 10, cy + 72), name, fill=(220, 225, 255), font=S)
d.text((40, H - 36), "Left: faithful redrawing of old procedural style. Right: exported transparent PNGs at small size.",
       fill=(170, 180, 210), font=S)
out = os.path.join(ROOT, "docs/visual_comparison_before_after.png")
im.save(out)
print("OK", out)
