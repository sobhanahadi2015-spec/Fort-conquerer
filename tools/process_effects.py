#!/usr/bin/env python3
"""Elemental effects exporter: black-background additive effect raws ->
transparent PNGs via luminance keying (alpha = max channel), dense-cropped,
max 512px. In-game these are drawn with additive ('lighter') blending.
Usage: python3 tools/process_effects.py"""
import os

from PIL import Image, ImageChops

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JOBS = [
    ("assets/effects/hydro/hydro_projectile_raw.png", "assets/effects/hydro/hydro_projectile.png"),
    ("assets/effects/pyro/pyro_impact_raw.png", "assets/effects/pyro/pyro_impact.png"),
    ("assets/effects/anemo/anemo_projectile_raw.png", "assets/effects/anemo/anemo_projectile.png"),
    ("assets/effects/electro/electro_impact_raw.png", "assets/effects/electro/electro_impact.png"),
    ("assets/effects/cryo/cryo_projectile_raw.png", "assets/effects/cryo/cryo_projectile.png"),
    ("assets/effects/hydro/hydro_aura_raw.png", "assets/effects/hydro/hydro_idle_aura.png"),
    ("assets/effects/hydro/hydro_attack_raw.png", "assets/effects/hydro/hydro_attack.png"),
    ("assets/effects/hydro/hydro_impact_raw.png", "assets/effects/hydro/hydro_impact.png"),
    ("assets/effects/hydro/hydro_special_raw.png", "assets/effects/hydro/hydro_special.png"),
    ("assets/effects/pyro/pyro_aura_raw.png", "assets/effects/pyro/pyro_idle_aura.png"),
    ("assets/effects/pyro/pyro_attack_raw.png", "assets/effects/pyro/pyro_attack.png"),
    ("assets/effects/pyro/pyro_projectile_raw.png", "assets/effects/pyro/pyro_projectile.png"),
    ("assets/effects/electro/electro_aura_raw.png", "assets/effects/electro/electro_idle_aura.png"),
    ("assets/effects/electro/electro_attack_raw.png", "assets/effects/electro/electro_attack.png"),
    ("assets/effects/pyro/pyro_special_raw.png", "assets/effects/pyro/pyro_special.png"),
    ("assets/effects/electro/electro_projectile_raw.png", "assets/effects/electro/electro_projectile.png"),
    ("assets/effects/electro/electro_special_raw.png", "assets/effects/electro/electro_special.png"),
    ("assets/effects/cryo/cryo_aura_raw.png", "assets/effects/cryo/cryo_idle_aura.png"),
    ("assets/effects/cryo/cryo_attack_raw.png", "assets/effects/cryo/cryo_attack.png"),
    ("assets/effects/cryo/cryo_impact_raw.png", "assets/effects/cryo/cryo_impact.png"),
    ("assets/effects/cryo/cryo_special_raw.png", "assets/effects/cryo/cryo_special.png"),
    ("assets/effects/geo/geo_aura_raw.png", "assets/effects/geo/geo_idle_aura.png"),
    ("assets/effects/geo/geo_attack_raw.png", "assets/effects/geo/geo_attack.png"),
    ("assets/effects/geo/geo_projectile_raw.png", "assets/effects/geo/geo_projectile.png"),
    ("assets/effects/geo/geo_impact_raw.png", "assets/effects/geo/geo_impact.png"),
    ("assets/effects/geo/geo_special_raw.png", "assets/effects/geo/geo_special.png"),
    ("assets/effects/light/light_aura_raw.png", "assets/effects/light/light_idle_aura.png"),
    ("assets/effects/light/light_attack_raw.png", "assets/effects/light/light_attack.png"),
    ("assets/effects/light/light_projectile_raw.png", "assets/effects/light/light_projectile.png"),
    ("assets/effects/light/light_impact_raw.png", "assets/effects/light/light_impact.png"),
    ("assets/effects/light/light_special_raw.png", "assets/effects/light/light_special.png"),
    ("assets/effects/anemo/anemo_aura_raw.png", "assets/effects/anemo/anemo_idle_aura.png"),
    ("assets/effects/anemo/anemo_attack_raw.png", "assets/effects/anemo/anemo_attack.png"),
    ("assets/effects/anemo/anemo_impact_raw.png", "assets/effects/anemo/anemo_impact.png"),
    ("assets/effects/anemo/anemo_special_raw.png", "assets/effects/anemo/anemo_special.png"),
    # add new effect raws here as they are generated:
    # ("assets/effects/geo/geo_attack_raw.png", "assets/effects/geo/geo_attack.png"),
]


def export_one(raw_rel, out_rel):
    raw = os.path.join(ROOT, raw_rel)
    out = os.path.join(ROOT, out_rel)
    if not os.path.exists(raw):
        print(f"SKIP (not generated yet): {raw_rel}")
        return False
    im = Image.open(raw).convert("RGB")
    r, g, b = im.split()
    alpha = ImageChops.lighter(ImageChops.lighter(r, g), b)
    rgba = im.convert("RGBA")
    rgba.putalpha(alpha)
    a = alpha.tobytes()
    w, h = alpha.size
    rows = [y for y in range(h) if sum(1 for v in a[y * w:(y + 1) * w] if v > 24) >= 6]
    cols = [x for x in range(w) if sum(1 for v in a[x::w] if v > 24) >= 6]
    if not rows or not cols:
        print(f"ERROR empty effect: {raw_rel}")
        return False
    box = (max(0, cols[0] - 8), max(0, rows[0] - 8), min(w, cols[-1] + 9), min(h, rows[-1] + 9))
    rgba = rgba.crop(box)
    scale = min(1.0, 512 / max(rgba.size))
    if scale < 1:
        rgba = rgba.resize((round(rgba.width * scale), round(rgba.height * scale)), Image.LANCZOS)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    rgba.save(out, optimize=True)
    print(f"OK  {out_rel}  {rgba.width}x{rgba.height}  {os.path.getsize(out) // 1024} KB")
    return True


if __name__ == "__main__":
    ok = sum(1 for r, o in JOBS if export_one(r, o))
    print(f"\nDone: {ok} exported.")
