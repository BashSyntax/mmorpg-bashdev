#!/usr/bin/env python3
"""
Lossless 1x lattice extractor for 3-up painted_motion sheets (idle_breath, cleric_walk, swap)
when gemini-3.1-flash-image paints 3 side-by-side figures at ~2x cell pitch on 2528x1696.
Extracts each figure on its exact true 1x logical pixel lattice via majority-vote block sampling,
snaps to the locked 35-color #28150c Cleric palette (preserving LIME/VIOLET signal dyes when present),
and writes clean painted_motion drawings.json compatible with check/join/swap.
"""
from __future__ import annotations
import json, os, sys
from pathlib import Path
from PIL import Image
import numpy as np
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
PAL_PATH = ROOT / "art/cleric/pixel-sprite/cleric_palette_35.json"

# Standard painted_motion signal dye colors (LIME and VIOLET ramps preserved when keep_dyes=True)
LIME_PAL = np.array([[0, 255, 0], [0, 210, 0], [0, 165, 0], [110, 255, 90], [45, 190, 25], [20, 130, 10]], dtype=np.int32)
VIOLET_PAL = np.array([[140, 40, 255], [115, 25, 215], [85, 15, 165], [175, 90, 255], [130, 55, 200], [90, 30, 145]], dtype=np.int32)


def load_cleric_palette() -> np.ndarray:
    data = json.loads(PAL_PATH.read_text(encoding="utf-8"))
    return np.array([[int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)] for h in data["colors"]], dtype=np.int32)


def is_magenta_bg(arr: np.ndarray) -> np.ndarray:
    r, g, b = arr[:, :, 0].astype(int), arr[:, :, 1].astype(int), arr[:, :, 2].astype(int)
    return (r > 185) & (b > 185) & (g < 105) & ((r + b - 2 * g) > 220)


def find_pitch_and_phase(crop: np.ndarray, fg_mask: np.ndarray, target_h: float) -> tuple[float, float, float]:
    h, w = crop.shape[:2]
    est_p = h / target_h
    gray = crop.astype(np.float32).mean(axis=2)
    gx = np.abs(np.diff(gray, axis=1)).mean(axis=0)
    gy = np.abs(np.diff(gray, axis=0)).mean(axis=1)

    lo = max(4.0, est_p * 0.88)
    hi = est_p * 1.12
    best_p, best_score = est_p, -1.0
    for step in range(int(lo * 20), int(hi * 20) + 1):
        p = step / 20.0
        # Evaluate grid edge energy along both X and Y
        sc_x = 0.0
        for ph in np.linspace(0, p, 10, endpoint=False):
            idx = np.round(np.arange(ph, len(gx), p)).astype(int)
            idx = idx[(idx >= 0) & (idx < len(gx))]
            if len(idx):
                sc_x = max(sc_x, float(gx[idx].mean()))
        sc_y = 0.0
        for ph in np.linspace(0, p, 10, endpoint=False):
            idx = np.round(np.arange(ph, len(gy), p)).astype(int)
            idx = idx[(idx >= 0) & (idx < len(gy))]
            if len(idx):
                sc_y = max(sc_y, float(gy[idx].mean()))
        sc = sc_x + sc_y
        if sc > best_score:
            best_score = sc
            best_p = p

    # Find best phase X and Y for best_p
    def best_ph(sig, p):
        bp, bs = 0.0, -1.0
        for ph in np.linspace(0, p, 24, endpoint=False):
            idx = np.round(np.arange(ph, len(sig), p)).astype(int)
            idx = idx[(idx >= 0) & (idx < len(sig))]
            if len(idx):
                s = float(sig[idx].mean())
                if s > bs:
                    bs, bp = s, ph
        return bp

    return best_p, best_ph(gx, best_p), best_ph(gy, best_p)


def sample_figure_1x(
    crop: np.ndarray,
    fg_mask: np.ndarray,
    pitch: float,
    ph_x: float,
    ph_y: float,
    pal_rgb: np.ndarray,
    keep_dyes: bool = False,
    loose: bool = False,
) -> np.ndarray:
    h, w = crop.shape[:2]
    # Sample centers between grid boundary edges
    xs_edges = np.arange(ph_x, w + 0.5, pitch)
    ys_edges = np.arange(ph_y, h + 0.5, pitch)
    if xs_edges[0] > pitch * 0.4:
        xs_edges = np.insert(xs_edges, 0, xs_edges[0] - pitch)
    if ys_edges[0] > pitch * 0.4:
        ys_edges = np.insert(ys_edges, 0, ys_edges[0] - pitch)
    if xs_edges[-1] < w - pitch * 0.4:
        xs_edges = np.append(xs_edges, xs_edges[-1] + pitch)
    if ys_edges[-1] < h - pitch * 0.4:
        ys_edges = np.append(ys_edges, ys_edges[-1] + pitch)

    nw = len(xs_edges) - 1
    nh = len(ys_edges) - 1
    out = np.zeros((nh, nw, 4), dtype=np.uint8)

    for gy in range(nh):
        y0 = max(0, int(round(ys_edges[gy] + pitch * 0.22)))
        y1 = min(h, int(round(ys_edges[gy + 1] - pitch * 0.22)))
        if y1 <= y0:
            y0 = max(0, int(round((ys_edges[gy] + ys_edges[gy + 1]) / 2)))
            y1 = min(h, y0 + 1)
        for gx in range(nw):
            x0 = max(0, int(round(xs_edges[gx] + pitch * 0.22)))
            x1 = min(w, int(round(xs_edges[gx + 1] - pitch * 0.22)))
            if x1 <= x0:
                x0 = max(0, int(round((xs_edges[gx] + xs_edges[gx + 1]) / 2)))
                x1 = min(w, x0 + 1)
            patch_m = fg_mask[y0:y1, x0:x1]
            if patch_m.mean() < 0.42:
                continue
            patch_rgb = crop[y0:y1, x0:x1][patch_m]
            med = np.median(patch_rgb, axis=0)
            out[gy, gx, :3] = np.round(med).astype(np.uint8)
            out[gy, gx, 3] = 255

    mask = out[:, :, 3] > 0
    lab, n = ndimage.label(mask)
    sizes = np.bincount(lab.ravel())
    sizes[0] = 0
    main_id = int(sizes.argmax())
    if not loose and n > 1:
        mask = lab == main_id
    elif loose and n > 1:
        # Keep main body plus any crisp VFX component >= 2 pixels
        keep_ids = {i for i in range(1, n + 1) if sizes[i] >= 2}
        mask = np.isin(lab, list(keep_ids))
    out[~mask] = 0
    main_mask = (lab == main_id)

    # Extra radiant holy highlight tones allowed ONLY on loose cast VFX frames (pure white-gold/sunlit yellow)
    vfx_pal = np.vstack([pal_rgb, np.array([[255, 252, 224], [255, 236, 130], [255, 212, 74]], dtype=np.int32)]) if loose else pal_rgb

    pts = out[mask, :3].astype(np.int32)
    if keep_dyes:
        r, g, b = pts[:, 0], pts[:, 1], pts[:, 2]
        is_lime = (g > r + 28) & (g > b + 28)
        is_violet = (b > g + 35) & (r > g + 18) & (b > 110)
        snapped = np.zeros_like(pts, dtype=np.uint8)
        normal = (~is_lime) & (~is_violet)
        if normal.any():
            diff = pts[normal, None, :] - vfx_pal[None, :, :]
            dist = (diff[:, :, 0] ** 2) * 2 + (diff[:, :, 1] ** 2) * 4 + (diff[:, :, 2] ** 2) * 3
            snapped[normal] = vfx_pal[dist.argmin(axis=1)].astype(np.uint8)
        if is_lime.any():
            lum = pts[is_lime].mean(axis=1)
            for idx_i, lval in enumerate(lum):
                if lval > 130:
                    snapped[np.where(is_lime)[0][idx_i]] = (96, 224, 32)
                elif lval > 80:
                    snapped[np.where(is_lime)[0][idx_i]] = (52, 176, 16)
                else:
                    snapped[np.where(is_lime)[0][idx_i]] = (24, 118, 12)
        if is_violet.any():
            lum = pts[is_violet].mean(axis=1)
            for idx_i, lval in enumerate(lum):
                if lval > 130:
                    snapped[np.where(is_violet)[0][idx_i]] = (156, 84, 240)
                elif lval > 85:
                    snapped[np.where(is_violet)[0][idx_i]] = (122, 46, 208)
                else:
                    snapped[np.where(is_violet)[0][idx_i]] = (84, 28, 152)
        out[mask, :3] = snapped
    else:
        diff = pts[:, None, :] - vfx_pal[None, :, :]
        dist = (diff[:, :, 0] ** 2) * 2 + (diff[:, :, 1] ** 2) * 4 + (diff[:, :, 2] ** 2) * 3
        out[mask, :3] = vfx_pal[dist.argmin(axis=1)].astype(np.uint8)

    # Guarantee exact #28150c outer 1px outline on the character body (preserve bright golden VFX pixels!)
    eroded = ndimage.binary_erosion(main_mask, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]]))
    border = main_mask & (~eroded)
    if loose:
        # Don't black-outline bright yellow/white glowing magic spikes attached to the book!
        br_lum = out[:, :, :3].astype(int).mean(axis=2)
        is_bright_gold = (out[:, :, 0] > 215) & (out[:, :, 1] > 185) & (br_lum > 185)
        border = border & (~is_bright_gold)
    out[border, :3] = (40, 21, 12)

    ys, xs = np.where(out[:, :, 3] > 0)
    return out[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]


def extract_sheet(painting_path: Path, out_dir: Path, prefix: str, target_h: float = 96.0, keep_dyes: bool = False, count: int = 3, loose: bool = False):
    im = Image.open(painting_path).convert("RGB")
    arr = np.array(im)
    bg = is_magenta_bg(arr)
    fg = ~bg
    H, W = arr.shape[:2]
    row_fg = fg.mean(axis=1)
    line_rows = np.where((np.arange(H) > int(H * 0.80)) & (row_fg > 0.55))[0]
    if len(line_rows) > 0:
        y0 = max(0, int(line_rows.min()) - 2)
        above_bg = bg[max(0, y0 - 4), :]
        fg[y0:H, above_bg] = False

    # Split into `count` horizontal zones cleanly so floating VFX (sparkles/runes) belong to their parent figure!
    lab, n = ndimage.label(fg)
    sizes = np.bincount(lab.ravel())
    sizes[0] = 0
    top_ids = np.argsort(-sizes)[:count]
    mains = []
    for cid in top_ids:
        m = lab == cid
        ys, xs = np.where(m)
        mains.append((float(xs.mean()), int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max()), m))
    mains.sort(key=lambda t: t[0])
    assert len(mains) == count, f"Expected {count} main figures, found {len(mains)}"

    # Build horizontal boundaries halfway between main figure centers
    bounds = [0]
    for i in range(count - 1):
        bounds.append(int(round((mains[i][3] + mains[i + 1][1]) / 2)))
    bounds.append(W)

    pal_rgb = load_cleric_palette()
    out_dir.mkdir(parents=True, exist_ok=True)

    # Estimate shared pitch strictly from the main body masks (so floating runes above head never skew height!)
    pitches = []
    main_heights = []
    for cx, x0, y0, x1, y1, m in mains:
        crop = arr[y0 : y1 + 1, x0 : x1 + 1]
        cm = m[y0 : y1 + 1, x0 : x1 + 1]
        p, _, _ = find_pitch_and_phase(crop, cm, target_h)
        pitches.append(p)
        main_heights.append(y1 - y0 + 1)
    shared_p = float(np.median(pitches))
    min_raw_h = min(main_heights)
    est_h = min_raw_h / shared_p
    if est_h < target_h - 3.0 or est_h > target_h + 2.5:
        shared_p = min_raw_h / target_h
    print(f"[{prefix}] detected pitches={[round(p,2) for p in pitches]} -> shared_p={shared_p:.3f} (min_body_h={min_raw_h/shared_p:.1f})")

    drawings_meta = {}
    prev_name = None
    for idx, (cx, x0, y0, x1, y1, m) in enumerate(mains, 1):
        zx0, zx1 = bounds[idx - 1], bounds[idx]
        if loose:
            zone_fg = fg[:, zx0:zx1]
            zys, zxs = np.where(zone_fg)
            bx0, by0, bx1, by1 = zx0 + int(zxs.min()), int(zys.min()), zx0 + int(zxs.max()), int(zys.max())
            crop = arr[by0 : by1 + 1, bx0 : bx1 + 1]
            cm = fg[by0 : by1 + 1, bx0 : bx1 + 1]
        else:
            crop = arr[y0 : y1 + 1, x0 : x1 + 1]
            cm = m[y0 : y1 + 1, x0 : x1 + 1]

        gray = crop.astype(np.float32).mean(axis=2)
        gx = np.abs(np.diff(gray, axis=1)).mean(axis=0)
        gy = np.abs(np.diff(gray, axis=0)).mean(axis=1)
        def best_ph_for(sig, p):
            bp, bs = 0.0, -1.0
            for ph in np.linspace(0, p, 30, endpoint=False):
                ii = np.round(np.arange(ph, len(sig), p)).astype(int)
                ii = ii[(ii >= 0) & (ii < len(sig))]
                if len(ii):
                    s = float(sig[ii].mean())
                    if s > bs:
                        bs, bp = s, ph
            return bp
        ph_x = best_ph_for(gx, shared_p)
        ph_y = best_ph_for(gy, shared_p)
        spr = sample_figure_1x(crop, cm, shared_p, ph_x, ph_y, pal_rgb, keep_dyes=keep_dyes, loose=loose)
        name = f"{prefix}{idx}"
        out_png = out_dir / f"{name}.png"
        Image.fromarray(spr).save(out_png)
        sh, sw = spr.shape[:2]
        print(f"  {name}: {sw}x{sh}")
        drawings_meta[name] = {
            "file": f"{name}.png",
            "link": prev_name,
            "dx": -sw // 2 if prev_name is None else 0,
            "y": 0,
            "placed": "feet",
            "size": [sw, sh],
        }
        prev_name = name

    dyes_map = {
        "near right boot": [
            [[96, 224, 32], [161, 118, 76]],
            [[52, 176, 16], [124, 82, 60]],
            [[24, 118, 12], [78, 47, 42]],
        ],
        "far left boot": [
            [[156, 84, 240], [161, 118, 76]],
            [[122, 46, 208], [124, 82, 60]],
            [[84, 28, 152], [78, 47, 42]],
        ],
    } if keep_dyes else {}
    meta = {
        "schema": "generate2dsprite.painted_drawings.v1",
        "sheet": prefix,
        "kind": "fit" if prefix != "b" else "between",
        "marks": {"near right boot": "lime", "far left boot": "violet"} if keep_dyes else {},
        "dyes": dyes_map,
        "drawings": drawings_meta,
    }
    (out_dir / "drawings.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")


if __name__ == "__main__":
    painting = Path(sys.argv[1])
    out_dir = Path(sys.argv[2])
    prefix = sys.argv[3]
    keep_dyes = "--dyes" in sys.argv
    loose = "--loose" in sys.argv
    count = 3
    for a in sys.argv[4:]:
        if a.startswith("--count="):
            count = int(a.split("=")[1])
    extract_sheet(painting, out_dir, prefix, target_h=96.0, keep_dyes=keep_dyes, count=count, loose=loose)
