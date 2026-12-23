#!/usr/bin/env python3
"""Fantasy Realms - battle sprite exporter.

Takes the *_raw.png generations (character on a solid white background),
removes the background by border flood-fill (only background connected to
the image border is removed, so white highlights *inside* a character are
kept), trims to the character bounding box, feathers the 2px edge against
the white fringe, and exports a transparent PNG sized for mobile.

Anchor convention (used by js/game.js):
  - bottom-center of the image = ground contact point / x position.
  - character faces RIGHT in the exported file; the game flips it
    horizontally for enemies (facing = -1).

Usage:  python3 tools/process_sprites.py
Requires: Pillow only (pip install pillow).
"""
import os
import sys
from collections import deque

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# (raw_path, out_path, target_height_px) -- width follows aspect ratio.
# Wolf is wide quadruped: cap its WIDTH instead via target_height=None rule
# encoded as a negative height meaning "target width".
JOBS = [
    ("assets/characters/mini_monsters/slime_base_battle_raw.png",
     "assets/characters/mini_monsters/slime_base.png", 512),
    ("assets/characters/mini_monsters/slime_fire_battle_raw.png",
     "assets/characters/mini_monsters/slime_fire.png", 512),
    ("assets/characters/mini_monsters/slime_ice_battle_raw.png",
     "assets/characters/mini_monsters/slime_ice.png", 512),
    ("assets/characters/infantry/mushroom_warrior_base_battle_raw.png",
     "assets/characters/infantry/mushroom_warrior_base.png", 512),
    ("assets/characters/infantry/shadow_knight_base_battle_raw.png",
     "assets/characters/infantry/shadow_knight_base.png", 640),
    ("assets/characters/animals/wolf_base_battle_raw.png",
     "assets/characters/animals/wolf_base.png", -1024),  # negative = target width

    # --- Phase 2: canonical six-element names (HYDRO/ELECTRO/PYRO/CRYO/GEO/LIGHT) ---
    ("assets/characters/mini_monsters/slime_hydro_battle_raw.png",
     "assets/characters/mini_monsters/slime_hydro.png", 512),
    ("assets/characters/mini_monsters/slime_electro_battle_raw.png",
     "assets/characters/mini_monsters/slime_electro.png", 512),
    ("assets/characters/mini_monsters/slime_geo_battle_raw.png",
     "assets/characters/mini_monsters/slime_geo.png", 512),
    ("assets/characters/mini_monsters/slime_light_battle_raw.png",
     "assets/characters/mini_monsters/slime_light.png", 512),
    ("assets/characters/mini_monsters/slime_fire_battle_raw.png",
     "assets/characters/mini_monsters/slime_pyro.png", 512),
    ("assets/characters/mini_monsters/slime_ice_battle_raw.png",
     "assets/characters/mini_monsters/slime_cryo.png", 512),
    ("assets/characters/infantry/shadow_knight_lightning_battle_raw.png",
     "assets/characters/infantry/shadow_knight_electro.png", 640),
    ("assets/characters/animals/wolf_hydro_battle_raw.png",
     "assets/characters/animals/wolf_hydro.png", -1024),
    ("assets/characters/animals/wolf_electro_battle_raw.png",
     "assets/characters/animals/wolf_electro.png", -1024),
    ("assets/characters/animals/wolf_geo_battle_raw.png",
     "assets/characters/animals/wolf_geo.png", -1024),
    ("assets/characters/animals/wolf_light_battle_raw.png",
     "assets/characters/animals/wolf_light.png", -1024),
    ("assets/characters/animals/wolf_fire_battle_raw.png",
     "assets/characters/animals/wolf_pyro.png", -1024),
    ("assets/characters/animals/wolf_ice_battle_raw.png",
     "assets/characters/animals/wolf_cryo.png", -1024),
    # --- elemental variants added in the next generation round ---
    ("assets/characters/infantry/mushroom_nature_battle_raw.png",
     "assets/characters/infantry/mushroom_nature.png", 512),
    ("assets/characters/infantry/mushroom_shadow_battle_raw.png",
     "assets/characters/infantry/mushroom_shadow.png", 512),
    ("assets/characters/infantry/shadow_knight_lightning_battle_raw.png",
     "assets/characters/infantry/shadow_knight_lightning.png", 640),
    ("assets/characters/infantry/shadow_knight_light_battle_raw.png",
     "assets/characters/infantry/shadow_knight_light.png", 640),
    ("assets/characters/animals/wolf_fire_battle_raw.png",
     "assets/characters/animals/wolf_fire.png", -1024),
    ("assets/characters/animals/wolf_ice_battle_raw.png",
     "assets/characters/animals/wolf_ice.png", -1024),
    # --- Phase 2 revision: ANEMO (7th element) + mushroom canonical set ---
    ("assets/characters/mini_monsters/slime_anemo_battle_raw.png",
     "assets/characters/mini_monsters/slime_anemo.png", 512),
    ("assets/characters/infantry/mushroom_hydro_battle_raw.png",
     "assets/characters/infantry/mushroom_hydro.png", 512),
    ("assets/characters/infantry/mushroom_electro_battle_raw.png",
     "assets/characters/infantry/mushroom_electro.png", 512),
    ("assets/characters/infantry/mushroom_pyro_battle_raw.png",
     "assets/characters/infantry/mushroom_pyro.png", 512),
    ("assets/characters/infantry/mushroom_cryo_battle_raw.png",
     "assets/characters/infantry/mushroom_cryo.png", 512),
    ("assets/characters/infantry/mushroom_geo_battle_raw.png",
     "assets/characters/infantry/mushroom_geo.png", 512),
    ("assets/characters/infantry/mushroom_light_battle_raw.png",
     "assets/characters/infantry/mushroom_light.png", 512),
    ("assets/characters/infantry/mushroom_anemo_battle_raw.png",
     "assets/characters/infantry/mushroom_anemo.png", 512),
    ("assets/characters/infantry/shadow_knight_anemo_battle_raw.png",
     "assets/characters/infantry/shadow_knight_anemo.png", 640),
    ("assets/characters/animals/wolf_anemo_battle_raw.png",
     "assets/characters/animals/wolf_anemo.png", -1024),
    # --- Phase 2: knight completion (hydro/pyro/cryo/geo) ---
    ("assets/characters/infantry/shadow_knight_hydro_battle_raw.png",
     "assets/characters/infantry/shadow_knight_hydro.png", 640),
    ("assets/characters/infantry/shadow_knight_pyro_battle_raw.png",
     "assets/characters/infantry/shadow_knight_pyro.png", 640),
    ("assets/characters/infantry/shadow_knight_cryo_battle_raw.png",
     "assets/characters/infantry/shadow_knight_cryo.png", 640),
    ("assets/characters/infantry/shadow_knight_geo_battle_raw.png",
     "assets/characters/infantry/shadow_knight_geo.png", 640),
    # --- Phase 2 new-category base battle sprites ---
    ("assets/characters/infantry/robots/giant_robot_base_battle_raw.png",
     "assets/characters/infantry/robots/giant_robot_base.png", 640),
    ("assets/characters/infantry/minotaurs/minotaur_base_battle_raw.png",
     "assets/characters/infantry/minotaurs/minotaur_base.png", 640),
    ("assets/characters/infantry/orcs/orc_base_battle_raw.png",
     "assets/characters/infantry/orcs/orc_base.png", 512),
    ("assets/characters/infantry/ninjas/ninja_base_battle_raw.png",
     "assets/characters/infantry/ninjas/ninja_base.png", 512),
    ("assets/characters/mages/elven/elven_mage_base_battle_raw.png",
     "assets/characters/mages/elven/elven_mage_base.png", 512),
    ("assets/characters/mages/human/human_mage_base_battle_raw.png",
     "assets/characters/mages/human/human_mage_base.png", 512),
    # --- Phase 2: crab base + robot 7 elements + minotaur (first 2) ---
    ("assets/characters/animals/giant_crabs/giant_crab_base_battle_raw.png",
     "assets/characters/animals/giant_crabs/giant_crab_base.png", -1024),
    ("assets/characters/infantry/robots/giant_robot_hydro_battle_raw.png",
     "assets/characters/infantry/robots/giant_robot_hydro.png", 640),
    ("assets/characters/infantry/robots/giant_robot_electro_battle_raw.png",
     "assets/characters/infantry/robots/giant_robot_electro.png", 640),
    ("assets/characters/infantry/robots/giant_robot_pyro_battle_raw.png",
     "assets/characters/infantry/robots/giant_robot_pyro.png", 640),
    ("assets/characters/infantry/robots/giant_robot_cryo_battle_raw.png",
     "assets/characters/infantry/robots/giant_robot_cryo.png", 640),
    ("assets/characters/infantry/robots/giant_robot_geo_battle_raw.png",
     "assets/characters/infantry/robots/giant_robot_geo.png", 640),
    ("assets/characters/infantry/robots/giant_robot_light_battle_raw.png",
     "assets/characters/infantry/robots/giant_robot_light.png", 640),
    ("assets/characters/infantry/robots/giant_robot_anemo_battle_raw.png",
     "assets/characters/infantry/robots/giant_robot_anemo.png", 640),
    ("assets/characters/infantry/minotaurs/minotaur_hydro_battle_raw.png",
     "assets/characters/infantry/minotaurs/minotaur_hydro.png", 640),
    ("assets/characters/infantry/minotaurs/minotaur_electro_battle_raw.png",
     "assets/characters/infantry/minotaurs/minotaur_electro.png", 640),
    # --- Phase 2: minotaur completion + giant crab first 4 elements ---
    ("assets/characters/infantry/minotaurs/minotaur_pyro_battle_raw.png",
     "assets/characters/infantry/minotaurs/minotaur_pyro.png", 640),
    ("assets/characters/infantry/minotaurs/minotaur_cryo_battle_raw.png",
     "assets/characters/infantry/minotaurs/minotaur_cryo.png", 640),
    ("assets/characters/infantry/minotaurs/minotaur_geo_battle_raw.png",
     "assets/characters/infantry/minotaurs/minotaur_geo.png", 640),
    ("assets/characters/infantry/minotaurs/minotaur_light_battle_raw.png",
     "assets/characters/infantry/minotaurs/minotaur_light.png", 640),
    ("assets/characters/infantry/minotaurs/minotaur_anemo_battle_raw.png",
     "assets/characters/infantry/minotaurs/minotaur_anemo.png", 640),
    ("assets/characters/animals/giant_crabs/giant_crab_hydro_battle_raw.png",
     "assets/characters/animals/giant_crabs/giant_crab_hydro.png", -1024),
    ("assets/characters/animals/giant_crabs/giant_crab_electro_battle_raw.png",
     "assets/characters/animals/giant_crabs/giant_crab_electro.png", -1024),
    ("assets/characters/animals/giant_crabs/giant_crab_pyro_battle_raw.png",
     "assets/characters/animals/giant_crabs/giant_crab_pyro.png", -1024),
    ("assets/characters/animals/giant_crabs/giant_crab_cryo_battle_raw.png",
     "assets/characters/animals/giant_crabs/giant_crab_cryo.png", -1024),
    # --- Phase 2: crab completion + orc 7 elements ---
    ("assets/characters/animals/giant_crabs/giant_crab_geo_battle_raw.png",
     "assets/characters/animals/giant_crabs/giant_crab_geo.png", -1024),
    ("assets/characters/animals/giant_crabs/giant_crab_light_battle_raw.png",
     "assets/characters/animals/giant_crabs/giant_crab_light.png", -1024),
    ("assets/characters/animals/giant_crabs/giant_crab_anemo_battle_raw.png",
     "assets/characters/animals/giant_crabs/giant_crab_anemo.png", -1024),
    ("assets/characters/infantry/orcs/orc_hydro_battle_raw.png",
     "assets/characters/infantry/orcs/orc_hydro.png", 512),
    ("assets/characters/infantry/orcs/orc_electro_battle_raw.png",
     "assets/characters/infantry/orcs/orc_electro.png", 512),
    ("assets/characters/infantry/orcs/orc_pyro_battle_raw.png",
     "assets/characters/infantry/orcs/orc_pyro.png", 512),
    ("assets/characters/infantry/orcs/orc_cryo_battle_raw.png",
     "assets/characters/infantry/orcs/orc_cryo.png", 512),
    ("assets/characters/infantry/orcs/orc_geo_battle_raw.png",
     "assets/characters/infantry/orcs/orc_geo.png", 512),
    ("assets/characters/infantry/orcs/orc_light_battle_raw.png",
     "assets/characters/infantry/orcs/orc_light.png", 512),
    ("assets/characters/infantry/orcs/orc_anemo_battle_raw.png",
     "assets/characters/infantry/orcs/orc_anemo.png", 512),
    # --- Phase 2: ninja 7 elements + elven mage first 3 ---
    ("assets/characters/infantry/ninjas/ninja_hydro_battle_raw.png",
     "assets/characters/infantry/ninjas/ninja_hydro.png", 512),
    ("assets/characters/infantry/ninjas/ninja_electro_battle_raw.png",
     "assets/characters/infantry/ninjas/ninja_electro.png", 512),
    ("assets/characters/infantry/ninjas/ninja_pyro_battle_raw.png",
     "assets/characters/infantry/ninjas/ninja_pyro.png", 512),
    ("assets/characters/infantry/ninjas/ninja_cryo_battle_raw.png",
     "assets/characters/infantry/ninjas/ninja_cryo.png", 512),
    ("assets/characters/infantry/ninjas/ninja_geo_battle_raw.png",
     "assets/characters/infantry/ninjas/ninja_geo.png", 512),
    ("assets/characters/infantry/ninjas/ninja_light_battle_raw.png",
     "assets/characters/infantry/ninjas/ninja_light.png", 512),
    ("assets/characters/infantry/ninjas/ninja_anemo_battle_raw.png",
     "assets/characters/infantry/ninjas/ninja_anemo.png", 512),
    ("assets/characters/mages/elven/elven_mage_hydro_battle_raw.png",
     "assets/characters/mages/elven/elven_mage_hydro.png", 512),
    ("assets/characters/mages/elven/elven_mage_electro_battle_raw.png",
     "assets/characters/mages/elven/elven_mage_electro.png", 512),
    ("assets/characters/mages/elven/elven_mage_pyro_battle_raw.png",
     "assets/characters/mages/elven/elven_mage_pyro.png", 512),
    # --- Phase 2: elven mage completion + human mage first 6 ---
    ("assets/characters/mages/elven/elven_mage_cryo_battle_raw.png",
     "assets/characters/mages/elven/elven_mage_cryo.png", 512),
    ("assets/characters/mages/elven/elven_mage_geo_battle_raw.png",
     "assets/characters/mages/elven/elven_mage_geo.png", 512),
    ("assets/characters/mages/elven/elven_mage_light_battle_raw.png",
     "assets/characters/mages/elven/elven_mage_light.png", 512),
    ("assets/characters/mages/elven/elven_mage_anemo_battle_raw.png",
     "assets/characters/mages/elven/elven_mage_anemo.png", 512),
    ("assets/characters/mages/human/human_mage_hydro_battle_raw.png",
     "assets/characters/mages/human/human_mage_hydro.png", 512),
    ("assets/characters/mages/human/human_mage_electro_battle_raw.png",
     "assets/characters/mages/human/human_mage_electro.png", 512),
    ("assets/characters/mages/human/human_mage_pyro_battle_raw.png",
     "assets/characters/mages/human/human_mage_pyro.png", 512),
    ("assets/characters/mages/human/human_mage_cryo_battle_raw.png",
     "assets/characters/mages/human/human_mage_cryo.png", 512),
    ("assets/characters/mages/human/human_mage_geo_battle_raw.png",
     "assets/characters/mages/human/human_mage_geo.png", 512),
    ("assets/characters/mages/human/human_mage_light_battle_raw.png",
     "assets/characters/mages/human/human_mage_light.png", 512),
    ("assets/characters/mages/human/human_mage_anemo_battle_raw.png",
     "assets/characters/mages/human/human_mage_anemo.png", 512),
    # --- attack poses (strike frames swapped in during swings/casts) ---
    ("assets/characters/mini_monsters/slime_attack_raw.png",
     "assets/characters/mini_monsters/slime_attack.png", 512),
    ("assets/characters/infantry/mushroom_attack_raw.png",
     "assets/characters/infantry/mushroom_attack.png", 512),
    ("assets/characters/infantry/shadow_knight_attack_raw.png",
     "assets/characters/infantry/shadow_knight_attack.png", 640),
    ("assets/characters/infantry/robots/giant_robot_attack_raw.png",
     "assets/characters/infantry/robots/giant_robot_attack.png", 640),
    ("assets/characters/infantry/minotaurs/minotaur_attack_raw.png",
     "assets/characters/infantry/minotaurs/minotaur_attack.png", 640),
    ("assets/characters/animals/giant_crabs/giant_crab_attack_raw.png",
     "assets/characters/animals/giant_crabs/giant_crab_attack.png", -1024),
    ("assets/characters/infantry/orcs/orc_attack_raw.png",
     "assets/characters/infantry/orcs/orc_attack.png", 512),
    ("assets/characters/infantry/ninjas/ninja_attack_raw.png",
     "assets/characters/infantry/ninjas/ninja_attack.png", 512),
    ("assets/characters/mages/elven/elven_mage_attack_raw.png",
     "assets/characters/mages/elven/elven_mage_attack.png", 512),
    ("assets/characters/mages/human/human_mage_attack_raw.png",
     "assets/characters/mages/human/human_mage_attack.png", 512),
]

BG_MIN = 240  # a pixel counts as background if ALL channels exceed this


def key_out_white(img: Image.Image) -> Image.Image:
    """Border flood-fill white removal with a feathered edge."""
    img = img.convert("RGB")
    w, h = img.size
    px = img.tobytes()
    n = w * h
    is_bg = bytearray(n)     # 1 = removed background
    visited = bytearray(n)

    def white_at(i):
        j = i * 3
        return px[j] > BG_MIN and px[j + 1] > BG_MIN and px[j + 2] > BG_MIN

    dq = deque()
    # seed from every border pixel that looks like background
    for x in range(w):
        for y in (0, h - 1):
            i = y * w + x
            if not visited[i] and white_at(i):
                visited[i] = 1
                is_bg[i] = 1
                dq.append(i)
    for y in range(h):
        for x in (0, w - 1):
            i = y * w + x
            if not visited[i] and white_at(i):
                visited[i] = 1
                is_bg[i] = 1
                dq.append(i)

    while dq:
        i = dq.popleft()
        x = i % w
        y = i // w
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                ni = ny * w + nx
                if not visited[ni] and white_at(ni):
                    visited[ni] = 1
                    is_bg[ni] = 1
                    dq.append(ni)

    out = img.convert("RGBA")
    opx = out.load()
    # alpha = 0 on removed bg; feather fg pixels touching bg by whiteness
    for y in range(h):
        row = y * w
        for x in range(w):
            i = row + x
            if is_bg[i]:
                opx[x, y] = (255, 255, 255, 0)
                continue
            touch = ((x > 0 and is_bg[i - 1]) or (x < w - 1 and is_bg[i + 1]) or
                     (y > 0 and is_bg[i - w]) or (y < h - 1 and is_bg[i + w]))
            if touch:
                r, g, b = opx[x, y][0], opx[x, y][1], opx[x, y][2]
                m = min(r, g, b)
                if m > 200:  # near-white edge pixel -> semi-transparent
                    a = int((255 - m) * 255 / 55)
                    opx[x, y] = (r, g, b, max(0, min(255, a)))
    return out



def remove_enclosed_white_pockets(rgba: Image.Image, min_px: int) -> Image.Image:
    """Remove large near-white background pockets fully enclosed by the
    character (e.g. between a giant robot's legs above its ground slab),
    which border flood-fill cannot reach. Only applied to the robot job:
    components must be large and must NOT touch any transparent pixel,
    so genuine white highlights on the silhouette edge are preserved."""
    w, h = rgba.size
    px = rgba.load()
    white = [[px[x, y][3] > 0 and px[x, y][0] > 243 and px[x, y][1] > 243 and px[x, y][2] > 243
              for x in range(w)] for y in range(h)]
    seen = [[False] * w for _ in range(h)]
    for yy in range(h):
        for xx in range(w):
            if white[yy][xx] and not seen[yy][xx]:
                comp = []
                dq = deque([(xx, yy)])
                seen[yy][xx] = True
                touches_transparent = False
                while dq:
                    x, y = dq.popleft()
                    comp.append((x, y))
                    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                        if 0 <= nx < w and 0 <= ny < h:
                            if px[nx, ny][3] == 0:
                                touches_transparent = True
                            elif white[ny][nx] and not seen[ny][nx]:
                                seen[ny][nx] = True
                                dq.append((nx, ny))
                if not touches_transparent and len(comp) > min_px:
                    for x, y in comp:
                        px[x, y] = (255, 255, 255, 0)
    return rgba

def dense_bbox(rgba: Image.Image):
    """Bounding box of *dense* alpha: ignores isolated noise specks
    (single stray pixels in the generated background). A row/column
    only counts if at least 0.5% of its pixels have alpha > 10."""
    a = rgba.getchannel("A")
    w, h = a.size
    data = a.tobytes()
    min_row = max(4, w // 200)
    min_col = max(4, h // 200)
    rows = [y for y in range(h)
            if sum(1 for v in data[y * w:(y + 1) * w] if v > 10) >= min_row]
    if not rows:
        return None
    cols = [x for x in range(w)
            if sum(1 for v in data[x::w] if v > 10) >= min_col]
    if not cols:
        return None
    return (cols[0], rows[0], cols[-1] + 1, rows[-1] + 1)


def export_one(raw_rel, out_rel, target):
    raw = os.path.join(ROOT, raw_rel)
    out = os.path.join(ROOT, out_rel)
    if not os.path.exists(raw):
        print(f"SKIP (not generated yet): {raw_rel}")
        return False
    img = Image.open(raw)
    rgba = key_out_white(img)
    if 'giant_robot' in out_rel:  # enclosed leg pocket (see helper)
        rgba = remove_enclosed_white_pockets(rgba, int(rgba.width * rgba.height * 0.005))
    # NOTE: RGBA getbbox() counts RGB!=0 even where alpha==0, so the
    # bounding box must come from the (dense) alpha channel.
    bbox = dense_bbox(rgba)
    if bbox is None:
        print(f"ERROR empty foreground: {raw_rel}")
        return False
    pad = 10
    l = max(0, bbox[0] - pad); t = max(0, bbox[1] - pad)
    r = min(rgba.width, bbox[2] + pad); b = min(rgba.height, bbox[3] + pad)
    rgba = rgba.crop((l, t, r, b))
    # gentle de-fringe blur of alpha edge only via slight shrink blur is
    # unnecessary; just resize for mobile delivery.
    if target > 0:
        scale = target / rgba.height
    else:
        scale = (-target) / rgba.width
    if scale < 1.0:
        new_size = (max(1, round(rgba.width * scale)), max(1, round(rgba.height * scale)))
        rgba = rgba.resize(new_size, Image.LANCZOS)
    if 'minotaur' in out_rel:
        # The generated minotaur battle pose faces LEFT; project convention
        # is facing RIGHT (game flips for enemies), so mirror the export.
        rgba = rgba.transpose(Image.FLIP_LEFT_RIGHT)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    rgba.save(out, optimize=True)
    kb = os.path.getsize(out) // 1024
    print(f"OK  {out_rel}  {rgba.width}x{rgba.height}  {kb} KB")
    return True


def main():
    ok = skip = 0
    for raw, out, target in JOBS:
        if export_one(raw, out, target):
            ok += 1
        else:
            skip += 1
    print(f"\nDone: {ok} exported, {skip} skipped.")


if __name__ == "__main__":
    sys.exit(0 if main() is None else 1)
