#!/usr/bin/env python3
"""Slice generated wolf sprite sheets into normalized transparent frames.

Walk sheet: 3 cols x 2 rows (the generator drew 6 wolves + labels) ->
candidates; the 4 most distinct (extended stride / gathered / extended /
gathered) become wolf_walk1..4.png in trot-cycle order.
Attack sheet: 1 col x 4 rows -> wolf_attack1..4.png top-to-bottom
(crouch -> leap -> bite -> landing).

Cells overlap slightly because the generator did not align wolves to a
perfect grid; inside each cell only the LARGEST connected alpha component
is kept (its pixels are masked in, everything else - labels, title text,
neighbouring wolves bleeding into the overlap - is erased).

All frames in a set share one scale factor (median bbox width -> 1024 px)
and one canvas, bottom-center anchored (game anchor convention).
Finally the attack canvas is height-padded to the walk canvas aspect so
the wolf keeps the same drawn height when the pose swaps walk -> attack.

Usage: python3 tools/make_wolf_anim.py
Requires: Pillow only.
"""
import os
import statistics
import sys
from collections import deque

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from process_sprites import key_out_white  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ANIM_DIR = os.path.join(ROOT, "assets/characters/animals")


def largest_component(cell):
    """Return (bbox, pixel_index_set) of the largest alpha>10 component."""
    w, h = cell.size
    alpha = cell.getchannel("A").tobytes()
    visited = bytearray(w * h)
    best = None  # (count, bbox, pixels)
    for start in range(w * h):
        if visited[start] or alpha[start] <= 10:
            continue
        pixels = []
        minx = maxx = start % w
        miny = maxy = start // w
        dq = deque([start])
        visited[start] = 1
        while dq:
            i = dq.popleft()
            pixels.append(i)
            x = i % w
            y = i // w
            if x < minx:
                minx = x
            elif x > maxx:
                maxx = x
            if y < miny:
                miny = y
            elif y > maxy:
                maxy = y
            if x > 0:
                n = i - 1
                if not visited[n] and alpha[n] > 10:
                    visited[n] = 1
                    dq.append(n)
            if x < w - 1:
                n = i + 1
                if not visited[n] and alpha[n] > 10:
                    visited[n] = 1
                    dq.append(n)
            if y > 0:
                n = i - w
                if not visited[n] and alpha[n] > 10:
                    visited[n] = 1
                    dq.append(n)
            if y < h - 1:
                n = i + w
                if not visited[n] and alpha[n] > 10:
                    visited[n] = 1
                    dq.append(n)
        if best is None or len(pixels) > best[0]:
            best = (len(pixels), (minx, miny, maxx + 1, maxy + 1), pixels)
    if best is None:
        return None, None
    return best[1], set(best[2])


def slice_sheet(raw_name, cols, rows, overlap_frac=0.18):
    """Tight, masked crops of the dominant wolf per cell, reading order."""
    path = os.path.join(ANIM_DIR, raw_name)
    img = key_out_white(Image.open(path))
    w, h = img.size
    print(f"{raw_name}: {w}x{h}, grid {cols}x{rows}, overlap {overlap_frac}")
    ox = int(w / cols * overlap_frac)
    oy = int(h / rows * overlap_frac)
    crops = []
    for r in range(rows):
        for c in range(cols):
            x0 = max(0, c * w // cols - ox)
            x1 = min(w, (c + 1) * w // cols + ox)
            y0 = max(0, r * h // rows - oy)
            y1 = min(h, (r + 1) * h // rows + oy)
            cell = img.crop((x0, y0, x1, y1))
            bbox, keep = largest_component(cell)
            if bbox is None:
                print(f"  cell ({c},{r}): EMPTY")
                continue
            pad = 10
            bx0 = max(0, bbox[0] - pad)
            by0 = max(0, bbox[1] - pad)
            bx1 = min(cell.width, bbox[2] + pad)
            by1 = min(cell.height, bbox[3] + pad)
            crop = cell.crop((bx0, by0, bx1, by1)).copy()
            px = crop.load()
            cw = crop.width
            for yy in range(crop.height):
                base = (by0 + yy) * cell.width + bx0
                for xx in range(cw):
                    if (base + xx) not in keep:
                        px[xx, yy] = (0, 0, 0, 0)
            crops.append(crop)
            print(f"  cell ({c},{r}) -> crop {crop.width}x{crop.height}")
    return crops


def normalize_set(crops, out_names):
    """One common scale factor; shared canvas; bottom-center anchor."""
    widths = [c.width for c in crops]
    scale = 1024 / statistics.median(widths)
    scaled = [c.resize((max(1, round(c.width * scale)),
                         max(1, round(c.height * scale))), Image.LANCZOS)
              for c in crops]
    cw = max(s.width for s in scaled) + 20
    ch = max(s.height for s in scaled) + 20
    for img, name in zip(scaled, out_names):
        canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        canvas.paste(img, ((cw - img.width) // 2, ch - img.height - 10), img)
        out = os.path.join(ANIM_DIR, name)
        canvas.save(out, optimize=True)
        print(f"OK  {name}  {canvas.width}x{canvas.height}  {os.path.getsize(out) // 1024} KB")
    return cw, ch


def pad_to_aspect(names, target_w, target_h):
    """Pad canvases (top) so every frame matches the walk canvas aspect."""
    for name in names:
        path = os.path.join(ANIM_DIR, name)
        img = Image.open(path)
        if img.size == (target_w, target_h):
            continue
        canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
        canvas.paste(img, ((target_w - img.width) // 2, target_h - img.height), img)
        canvas.save(path, optimize=True)
        print(f"PAD {name} -> {target_w}x{target_h}")


def montage(names, out_name, cols=4):
    imgs = [Image.open(os.path.join(ANIM_DIR, n)) for n in names]
    cw = max(i.width for i in imgs)
    ch = max(i.height for i in imgs)
    rows = (len(imgs) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * cw, rows * ch), (255, 255, 255, 255))
    for i, im in enumerate(imgs):
        sheet.paste(im, ((i % cols) * cw + (cw - im.width) // 2,
                         (i // cols) * ch + (ch - im.height)), im)
    sheet.save(os.path.join(ANIM_DIR, out_name))
    print(f"preview: {out_name}")


def main():
    walk_cands = slice_sheet("wolf_walk_sheet_raw.png", 3, 2, overlap_frac=0.10)
    # reading order: extended, gathered, gathered, extended, extended, gathered
    picked_idx = [0, 1, 3, 5]
    walk = [walk_cands[i] for i in picked_idx]
    walk_names = [f"wolf_walk{i + 1}.png" for i in range(4)]
    ww, wh = normalize_set(walk, walk_names)
    montage(walk_names, "wolf_walk_preview.png")

    atk = slice_sheet("wolf_attack_sheet_raw.png", 1, 4, overlap_frac=0.20)
    atk_names = [f"wolf_attack{i + 1}.png" for i in range(4)]
    aw, _ah = normalize_set(atk, atk_names)
    # keep attack canvas WIDTH (never crop the wolf); grow height to the
    # walk aspect ratio ww/wh instead.
    pad_to_aspect(atk_names, aw, round(aw * wh / ww))
    montage(atk_names, "wolf_attack_preview.png")


if __name__ == "__main__":
    main()
