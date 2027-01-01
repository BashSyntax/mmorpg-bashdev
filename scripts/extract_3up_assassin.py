#!/usr/bin/env python3
"""
Lossless 1x lattice extractor for 3-up and 6-up painted_motion sheets of the
Eclipse Night-Phantom Assassin on a flat GREEN (#00FF00) background.
Extracts each figure on its exact true 1x logical pixel lattice via majority-vote
block sampling, snaps to Assassin's locked 35-color #28150c palette (preserving
CYAN/RED walk leg dyes when keep_dyes=True, and 3 crisp opaque moon-silver /
amethyst slash VFX tones when loose=True), and writes painted_motion drawings.json.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
PAL_PATH = ROOT / "art/assassin/pixel-sprite/assassin_palette.json"

# 3 opaque razor-crisp eclipse slash VFX tones allowed ONLY on eclipse_slash (loose=True)
VFX_SLASH_TONES = np.array(
    [
        [244, 242, 255],  # #f4f2ff crisp moon-silver core
        [200, 100, 255],  # #c864ff vivid amethyst-violet slash highlight
        [148, 50, 240],   # #9432f0 bright eclipse-violet slash body
    ],
    dtype=np.int32,
)

# Exact CYAN and RED signal ramps matching painted_motion.py SIGNALS
CYAN_RAMP = [
    (140, 251, 255),
    (31, 224, 255),
    (10, 155, 224),
    (6, 110, 172),
    (4, 72, 122),
]
RED_RAMP = [
    (255, 138, 128),
    (255, 42, 42),
    (181, 14, 30),
    (125, 8, 20),
    (76, 4, 12),
]


def load_assassin_palette() -> np.ndarray:
    data = json.loads(PAL_PATH.read_text(encoding="utf-8"))
    return np.array(
        [[int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)] for h in data["colors"]],
        dtype=np.int32,
    )


def is_green_bg(arr: np.ndarray) -> np.ndarray:
    r = arr[:, :, 0].astype(np.int32)
    g = arr[:, :, 1].astype(np.int32)
    b = arr[:, :, 2].astype(np.int32)
    return (g > 155) & ((g - np.maximum(r, b)) > 55)


def find_pitch_and_phase(crop: np.ndarray, target_h: float) -> tuple[float, float, float]:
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

    def best_ph(sig: np.ndarray, p: float) -> float:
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
        keep_ids = {i for i in range(1, n + 1) if sizes[i] >= 2}
        mask = np.isin(lab, list(keep_ids))
    out[~mask] = 0
    main_mask = lab == main_id

    vfx_pal = np.vstack([pal_rgb, VFX_SLASH_TONES]) if loose else pal_rgb

    pts = out[mask, :3].astype(np.int32)
    # Clamp faint green key residue before palette matching (preserve cyan G when keep_dyes=True!)
    if not keep_dyes:
        g_ex = pts[:, 1] - np.maximum(pts[:, 0], pts[:, 2])
        spill = g_ex > 12
        if spill.any():
            pts[spill, 1] = np.maximum(pts[spill, 0], pts[spill, 2]) + 2

    if keep_dyes:
        ys_m, xs_m = np.where(mask)
        in_boot_zone = ys_m >= int(nh * 0.65)
        r, g, b = pts[:, 0], pts[:, 1], pts[:, 2]
        # Restrict CYAN/RED boot dye detection strictly to lower leg/boot zone (never face/hands!)
        is_cyan = in_boot_zone & (g > r + 42) & (b > r + 48) & (b > 95)
        is_red = in_boot_zone & (r > g + 52) & (r > b + 52) & (r > 100) & (g < 145)
        snapped = np.zeros_like(pts, dtype=np.uint8)
        normal = (~is_cyan) & (~is_red)
        if normal.any():
            npts = pts[normal].copy()
            g_ex = npts[:, 1] - np.maximum(npts[:, 0], npts[:, 2])
            spill = g_ex > 12
            if spill.any():
                npts[spill, 1] = np.maximum(npts[spill, 0], npts[spill, 2]) + 2
            diff = npts[:, None, :] - vfx_pal[None, :, :]
            dist = (diff[:, :, 0] ** 2) * 2 + (diff[:, :, 1] ** 2) * 4 + (diff[:, :, 2] ** 2) * 3
            snapped[normal] = vfx_pal[dist.argmin(axis=1)].astype(np.uint8)
        if is_cyan.any():
            c_idx = np.where(is_cyan)[0]
            lum = pts[is_cyan].mean(axis=1)
            for k, lv in enumerate(lum):
                if lv > 185:
                    snapped[c_idx[k]] = CYAN_RAMP[0]
                elif lv > 140:
                    snapped[c_idx[k]] = CYAN_RAMP[1]
                elif lv > 105:
                    snapped[c_idx[k]] = CYAN_RAMP[2]
                elif lv > 72:
                    snapped[c_idx[k]] = CYAN_RAMP[3]
                else:
                    snapped[c_idx[k]] = CYAN_RAMP[4]
        if is_red.any():
            r_idx = np.where(is_red)[0]
            lum = pts[is_red].mean(axis=1)
            for k, lv in enumerate(lum):
                if lv > 155:
                    snapped[r_idx[k]] = RED_RAMP[0]
                elif lv > 110:
                    snapped[r_idx[k]] = RED_RAMP[1]
                elif lv > 78:
                    snapped[r_idx[k]] = RED_RAMP[2]
                elif lv > 50:
                    snapped[r_idx[k]] = RED_RAMP[3]
                else:
                    snapped[r_idx[k]] = RED_RAMP[4]
        out[mask, :3] = snapped
    else:
        diff = pts[:, None, :] - vfx_pal[None, :, :]
        dist = (diff[:, :, 0] ** 2) * 2 + (diff[:, :, 1] ** 2) * 4 + (diff[:, :, 2] ** 2) * 3
        out[mask, :3] = vfx_pal[dist.argmin(axis=1)].astype(np.uint8)

    # Guarantee exact #28150c outer 1px outline on the character body (preserve radiant moon-white/amethyst slash arcs!)
    eroded = ndimage.binary_erosion(main_mask, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]]))
    border = main_mask & (~eroded)
    if loose:
        is_bright_slash = (
            ((out[:, :, 0] >= 220) & (out[:, :, 1] >= 220) & (out[:, :, 2] >= 235))
            | ((out[:, :, 0] >= 135) & (out[:, :, 2] >= 220) & (out[:, :, 1] <= 125))
        )
        border = border & (~is_bright_slash)
    out[border, :3] = (40, 21, 12)

    ys, xs = np.where(out[:, :, 3] > 0)
    return out[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]


def restore_boot_dyes(im_arr: np.ndarray) -> np.ndarray:
    """Restore CYAN/RED walk boot dyes back to Assassin's exact strapped brown leather boot ramp (0 stray dye!)."""
    out = im_arr.copy()
    op = out[:, :, 3] == 255
    rgb = out[:, :, :3].astype(np.int32)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    is_cyan = op & (g > r + 42) & (b > r + 48) & (b > 95)
    is_red = op & (r > g + 55) & (r > b + 55) & (r > 105) & (g < 140)
    # Exact brown boot tones from Assassin's locked 35-color palette:
    # highlight #a86553 / #61372c, mid #512d29, shadow #492725 / #391d24
    boot_ramp = [
        (0x61, 0x37, 0x2C),
        (0x51, 0x2D, 0x29),
        (0x49, 0x27, 0x25),
        (0x39, 0x1D, 0x24),
        (0x36, 0x1C, 0x27),
    ]
    for mask_d, ramp in ((is_cyan, CYAN_RAMP), (is_red, RED_RAMP)):
        if not mask_d.any():
            continue
        ys, xs = np.where(mask_d)
        pts = rgb[ys, xs]
        ramp_arr = np.array(ramp, dtype=np.int32)
        d2 = ((pts[:, None, :] - ramp_arr[None, :, :]) ** 2).sum(axis=2)
        idx = d2.argmin(axis=1)
        for k, bi in enumerate(idx):
            out[ys[k], xs[k], :3] = boot_ramp[min(int(bi), len(boot_ramp) - 1)]
    return out


def extract_sheet(
    painting_path: Path,
    out_dir: Path,
    prefix: str,
    target_h: float = 95.0,
    keep_dyes: bool = False,
    count: int = 3,
    rows: int = 1,
    loose: bool = False,
) -> None:
    im = Image.open(painting_path).convert("RGB")
    arr = np.array(im)
    bg = is_green_bg(arr)
    fg = ~bg
    H, W = arr.shape[:2]

    # Strip any thin painted ground bar (even across 3 figures!) BEFORE connected-component labeling
    # A floor line sits in the lower 25% of each row band and spans wide green-separated gaps
    row_h = H // rows
    for rr in range(rows):
        ry0 = rr * row_h
        ry1 = H if rr == rows - 1 else (rr + 1) * row_h
        band_h = ry1 - ry0
        # 1) Strip horizontal ground bars joining/under boots
        for ry in range(ry0 + int(band_h * 0.72), ry1):
            if fg[ry].mean() > 0.28:
                above_is_bg = bg[max(ry0, ry - 14), :]
                # Clear pixels on this row that have pure green sky 14px above them (floor bar / shadow oval wings!)
                fg[ry, above_is_bg] = False
        # 2) Strip detached dark-green shadow ovals or text captions strictly below main figures in each band!
        # Find main body rows (where dense columns exist) vs disconnected text captions at bottom 15% of band
        if rows == 2:
            # In 2-row 6-up sheets, text captions sit strictly in the bottom 12% of each row band and are pure dark text
            cap_y0 = ry0 + int(band_h * 0.87)
            sub_fg = fg[cap_y0:ry1, :]
            sub_lab, sub_n = ndimage.label(sub_fg)
            for cid in range(1, sub_n + 1):
                cm = sub_lab == cid
                ys_c, xs_c = np.where(cm)
                # Touching top of cap_y0 means part of a boot/slash! Detached below = caption letter!
                if int(ys_c.min()) > 1:
                    # Check if pure dark text (no bright violet/white slash sparks!)
                    px = arr[cap_y0:ry1, :][cm]
                    is_dark = (px.max(axis=1) < 95).mean() > 0.75
                    if is_dark:
                        fg[cap_y0:ry1, :][cm] = False

    # Also strip any tiny dark-green shadow dots (dark green tint where G > R + 15 & G > B + 15 & G < 165)
    r_ch = arr[:, :, 0].astype(np.int32)
    g_ch = arr[:, :, 1].astype(np.int32)
    b_ch = arr[:, :, 2].astype(np.int32)
    dark_green_shadow = fg & (g_ch > r_ch + 20) & (g_ch > b_ch + 20) & (r_ch < 80) & (b_ch < 80)
    fg[dark_green_shadow] = False

    pal_rgb = load_assassin_palette()
    out_dir.mkdir(parents=True, exist_ok=True)

    # Support 1-row (3-up / 2-up) OR 2-row (6-up: 3 cols x 2 rows) cleanly!
    cols = count // rows
    assert cols * rows == count, f"count={count} not divisible by rows={rows}"

    # Split vertically into `rows` bands.
    # First try pure connected-component separation (exact non-clipping when figures don't touch!);
    # fall back to column-density valley splitting ONLY when two figures actually touch!
    slots = []
    for rr in range(rows):
        ry0 = rr * row_h
        ry1 = H if rr == rows - 1 else (rr + 1) * row_h
        band_fg = fg[ry0:ry1, :]
        lab_b, n_b = ndimage.label(band_fg)
        sizes_b = np.bincount(lab_b.ravel())
        sizes_b[0] = 0
        big_ids = [cid for cid in range(1, n_b + 1) if sizes_b[cid] > 25000]
        use_cc = (len(big_ids) == cols)
        if use_cc:
            mains = []
            for cid in big_ids:
                m_c = lab_b == cid
                ys_c, xs_c = np.where(m_c)
                mains.append((float(xs_c.mean()), int(xs_c.min()), int(ys_c.min()) + ry0, int(xs_c.max()), int(ys_c.max()) + ry0, m_c, ry0, ry1))
            mains.sort(key=lambda t: t[0])
            bounds = [0]
            for i in range(cols - 1):
                bounds.append(int(round((mains[i][3] + mains[i + 1][1]) / 2)))
            bounds.append(W)
            for i, m_info in enumerate(mains):
                slots.append((m_info, bounds[i], bounds[i + 1]))
        else:
            col_counts = band_fg.sum(axis=0)
            bounds = [0]
            for k in range(1, cols):
                nom = int(round(W * k / cols))
                lo_x = max(bounds[-1] + 50, nom - int(W * 0.10))
                hi_x = min(W - 50, nom + int(W * 0.10))
                seg = col_counts[lo_x : hi_x + 1]
                min_v = int(seg.min())
                cands = np.where(seg == min_v)[0] + lo_x
                best_x = int(cands[np.argmin(np.abs(cands - nom))])
                bounds.append(best_x)
            bounds.append(W)

            for i in range(cols):
                zx0, zx1 = bounds[i], bounds[i + 1]
                zone_fg = band_fg[:, zx0:zx1]
                lab, n = ndimage.label(zone_fg)
                sizes = np.bincount(lab.ravel())
                sizes[0] = 0
                assert n > 0 and sizes.max() > 1000, f"Row {rr} col {i}: no figure found in x={zx0}..{zx1}"
                cid = int(sizes.argmax())
                m_zone = lab == cid
                ys, xs = np.where(m_zone)
                m_full = np.zeros_like(band_fg, dtype=bool)
                m_full[:, zx0:zx1] = m_zone
                m_info = (float(xs.mean() + zx0), int(xs.min() + zx0), int(ys.min()) + ry0, int(xs.max() + zx0), int(ys.max()) + ry0, m_full, ry0, ry1)
                slots.append((m_info, zx0, zx1))

    # Estimate shared pitch across all slots strictly from main body heights.
    # For 6-up slash sheets where individual frames can sit on slightly distinct pitches (e.g. a1=7.25 vs a2..a6=6.62),
    # allow per-slot native pitch when a slot's detected pitch differs >5% from ref while keeping body height ~95px!
    pitches = []
    main_heights = []
    for (cx, x0, y0, x1, y1, m, ry0, ry1), zx0, zx1 in slots:
        crop = arr[y0 : y1 + 1, x0 : x1 + 1]
        p, _, _ = find_pitch_and_phase(crop, target_h)
        pitches.append(p)
        main_heights.append(y1 - y0 + 1)
    shared_p = float(np.median(pitches))
    ref_raw_h = main_heights[0] if (loose and count >= 6) else min(main_heights)
    est_h = ref_raw_h / shared_p
    tol = 1.0 if (loose and count >= 6) else 2.5
    if est_h < target_h - tol or est_h > target_h + tol:
        shared_p = ref_raw_h / target_h
    print(f"[{prefix}] detected pitches={[round(p,2) for p in pitches]} -> shared_p={shared_p:.3f} (ref_body_h={ref_raw_h/shared_p:.1f})")

    drawings_meta = {}
    prev_name = None
    for idx, ((cx, x0, y0, x1, y1, m, ry0, ry1), zx0, zx1) in enumerate(slots, 1):
        # Use per-slot pitch if this is a 6-up sheet and the slot's true detected pitch differs noticeably from shared_p
        slot_p = shared_p
        if loose and count >= 6 and abs(pitches[idx - 1] - shared_p) / shared_p > 0.055:
            cand_h = main_heights[idx - 1] / pitches[idx - 1]
            if target_h - 6.0 <= cand_h <= target_h + 18.0:
                slot_p = pitches[idx - 1]

        if loose:
            zone_fg = fg[ry0:ry1, zx0:zx1]
            zys, zxs = np.where(zone_fg)
            bx0, by0 = zx0 + int(zxs.min()), ry0 + int(zys.min())
            bx1, by1 = zx0 + int(zxs.max()), ry0 + int(zys.max())
            crop = arr[by0 : by1 + 1, bx0 : bx1 + 1]
            cm = fg[by0 : by1 + 1, bx0 : bx1 + 1]
        else:
            crop = arr[y0 : y1 + 1, x0 : x1 + 1]
            cm = m[y0 - ry0 : y1 - ry0 + 1, x0 : x1 + 1]

        gray = crop.astype(np.float32).mean(axis=2)
        gx = np.abs(np.diff(gray, axis=1)).mean(axis=0)
        gy = np.abs(np.diff(gray, axis=0)).mean(axis=1)

        def best_ph_for(sig: np.ndarray, p: float) -> float:
            bp, bs = 0.0, -1.0
            for ph in np.linspace(0, p, 30, endpoint=False):
                ii = np.round(np.arange(ph, len(sig), p)).astype(int)
                ii = ii[(ii >= 0) & (ii < len(sig))]
                if len(ii):
                    s = float(sig[ii].mean())
                    if s > bs:
                        bs, bp = s, ph
            return bp

        ph_x = best_ph_for(gx, slot_p)
        ph_y = best_ph_for(gy, slot_p)
        spr = sample_figure_1x(crop, cm, slot_p, ph_x, ph_y, pal_rgb, keep_dyes=keep_dyes, loose=loose)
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

    dyes_map = (
        {
            "near right boot": [
                [list(CYAN_RAMP[0]), [0x61, 0x37, 0x2C]],
                [list(CYAN_RAMP[1]), [0x51, 0x2D, 0x29]],
                [list(CYAN_RAMP[2]), [0x49, 0x27, 0x25]],
                [list(CYAN_RAMP[3]), [0x39, 0x1D, 0x24]],
                [list(CYAN_RAMP[4]), [0x36, 0x1C, 0x27]],
            ],
            "far left boot": [
                [list(RED_RAMP[0]), [0x61, 0x37, 0x2C]],
                [list(RED_RAMP[1]), [0x51, 0x2D, 0x29]],
                [list(RED_RAMP[2]), [0x49, 0x27, 0x25]],
                [list(RED_RAMP[3]), [0x39, 0x1D, 0x24]],
                [list(RED_RAMP[4]), [0x36, 0x1C, 0x27]],
            ],
        }
        if keep_dyes
        else {}
    )
    meta = {
        "schema": "generate2dsprite.painted_drawings.v1",
        "sheet": prefix,
        "kind": "fit" if prefix != "b" else "between",
        "marks": {"near right boot": "cyan", "far left boot": "red"} if keep_dyes else {},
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
    rows = 1
    target_h = 95.0
    for a in sys.argv[4:]:
        if a.startswith("--count="):
            count = int(a.split("=")[1])
        elif a.startswith("--rows="):
            rows = int(a.split("=")[1])
        elif a.startswith("--height="):
            target_h = float(a.split("=")[1])
    extract_sheet(painting, out_dir, prefix, target_h=target_h, keep_dyes=keep_dyes, count=count, rows=rows, loose=loose)
