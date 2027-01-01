#!/usr/bin/env python3
"""
Assemble, align, dye-restore, palette-lock, and visually QA all Phase 3 Assassin
animations (`idle_breath` 4f 1360ms, `assassin_walk` 6f 540ms, `eclipse_slash` 8f 750ms)
for one or more directions (`se`, or `s se e ne n`).

Enforces on EVERY exported frame:
  - Exact 35-color #28150c Assassin palette (+ 3 opaque moon-silver/amethyst VFX tones ONLY on eclipse_slash)
  - 0 stray CYAN/RED walk dyes
  - 0 off-palette pixels, 0 semi-alpha pixels
  - 1 connected component on idle_breath & assassin_walk
  - Exact foot_y baseline pinning & centered horizontal foot anchor
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
PAL_PATH = ROOT / "art/assassin/pixel-sprite/assassin_palette.json"
REVIEW_DIR = Path("/Users/bash/.gemini/antigravity/brain/e3d9b47f-bb9f-4d82-a071-9b4b53f609ad/assassin_review")

VFX_SLASH_TONES = np.array(
    [
        [244, 242, 255],  # #f4f2ff moon-silver core
        [200, 100, 255],  # #c864ff bright amethyst
        [148, 50, 240],   # #9432f0 eclipse-violet
    ],
    dtype=np.int32,
)

# Exact brown leather boot tones from Assassin's locked 35-color palette
BOOT_RAMP = np.array(
    [
        [0xA8, 0x65, 0x53],  # warm leather highlight
        [0x61, 0x37, 0x2C],  # leather upper mid
        [0x51, 0x2D, 0x29],  # leather mid
        [0x49, 0x27, 0x25],  # leather shadow
        [0x39, 0x1D, 0x24],  # leather deep shadow
    ],
    dtype=np.uint8,
)


def load_palette() -> tuple[np.ndarray, set[tuple[int, int, int]]]:
    data = json.loads(PAL_PATH.read_text(encoding="utf-8"))
    arr = np.array([[int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)] for h in data["colors"]], dtype=np.int32)
    pset = {tuple(int(x) for x in row) for row in arr}
    return arr, pset


def is_green_bg(arr: np.ndarray) -> np.ndarray:
    r = arr[:, :, 0].astype(np.int32)
    g = arr[:, :, 1].astype(np.int32)
    b = arr[:, :, 2].astype(np.int32)
    return (g > 155) & ((g - np.maximum(r, b)) > 55)


def strip_ground_bars(fg: np.ndarray) -> np.ndarray:
    """Remove thin dark horizontal floor lines painted directly under boots in walk sheets."""
    out = fg.copy()
    H, W = out.shape
    # Check bottom 15% of each column/band for 1..14px tall dark floor bars wider than figure boots
    # Actually detect horizontal runs spanning wide green-separated gaps on rows near the bottom of figures
    for r in range(int(H * 0.75), H):
        # A painted ground line has >25% consecutive run with empty green directly below AND above its wings
        row = out[r]
        if row.mean() > 0.55:
            above = out[max(0, r - 6)]
            out[r, ~above] = False
    return out


def strip_bottom_bar_1x(spr: np.ndarray) -> np.ndarray:
    """Remove a 1-2px horizontal dark floor bar touching the very bottom of an extracted 1x walk sprite."""
    out = spr.copy()
    h, w = out.shape[:2]
    # Check bottom 3 rows: if a row has wide horizontal extent (>55% of sprite width) and mostly dark outline #28150c
    # while row above it has boots only (much narrower), remove the bar pixels outside boot columns!
    for r in range(h - 1, max(0, h - 4), -1):
        op_r = out[r, :, 3] == 255
        if op_r.sum() == 0:
            continue
        above_idx = max(0, r - 3)
        op_above = out[above_idx, :, 3] == 255
        dark_r = op_r & (out[r, :, 0] < 55) & (out[r, :, 1] < 35) & (out[r, :, 2] < 30)
        if dark_r.sum() > max(18, int(op_above.sum() * 1.45)) and op_r.sum() > int(w * 0.48):
            # Keep only columns within 1px of boots directly above
            boot_dil = ndimage.binary_dilation(out[max(0, r - 2), :, 3] == 255, iterations=1)
            clear_cols = dark_r & (~boot_dil)
            out[r, clear_cols] = 0
    # Re-crop tight
    ys, xs = np.where(out[:, :, 3] == 255)
    if len(ys):
        return out[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    return out


def restore_dyes_clean(spr: np.ndarray, pal_rgb: np.ndarray) -> np.ndarray:
    """Restore any CYAN/RED walk dyes back to Assassin's exact brown strapped leather boots (0 stray dye!)."""
    out = spr.copy()
    h, w = out.shape[:2]
    op = out[:, :, 3] == 255
    rgb = out[:, :, :3].astype(np.int32)
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]

    # Broad detection so zero stray cyan/red fringe pixel ever survives
    is_cyan = op & (g > r + 28) & (b > r + 32) & (b > 75)
    is_red = op & (r > g + 48) & (r > b + 48) & (r > 95) & (g < 130)
    # Only touch legs/boots for red (y >= 62% of sprite) so warm skin/hands stay 100% untouched!
    yy = np.arange(h)[:, None]
    is_red = is_red & (yy >= int(h * 0.62))

    for mask in (is_cyan, is_red):
        if not mask.any():
            continue
        ys, xs = np.where(mask)
        lum = (0.299 * r[ys, xs] + 0.587 * g[ys, xs] + 0.114 * b[ys, xs])
        for k in range(len(ys)):
            lv = float(lum[k])
            if lv > 165:
                col = BOOT_RAMP[0]
            elif lv > 125:
                col = BOOT_RAMP[1]
            elif lv > 92:
                col = BOOT_RAMP[2]
            elif lv > 60:
                col = BOOT_RAMP[3]
            else:
                col = BOOT_RAMP[4]
            out[ys[k], xs[k], :3] = col

    # Final strict snap to exact 35-color Assassin palette
    pts = out[op, :3].astype(np.int32)
    diff = pts[:, None, :] - pal_rgb[None, :, :]
    dist = (diff[:, :, 0] ** 2) * 2 + (diff[:, :, 1] ** 2) * 4 + (diff[:, :, 2] ** 2) * 3
    out[op, :3] = pal_rgb[dist.argmin(axis=1)].astype(np.uint8)
    out[:, :, 3] = np.where(op, 255, 0).astype(np.uint8)
    return out


def keep_clean_components(spr: np.ndarray, loose: bool = False) -> np.ndarray:
    out = spr.copy()
    op = out[:, :, 3] == 255
    lab, n = ndimage.label(op)
    if n <= 1:
        return out
    sizes = np.bincount(lab.ravel())
    sizes[0] = 0
    main_id = int(sizes.argmax())
    if not loose:
        out[lab != main_id] = 0
    else:
        # Keep main body + crisp VFX components >= 2px that are bright moon-silver/amethyst (never dark stray specks!)
        keep = {main_id}
        for cid in range(1, n + 1):
            if cid == main_id or sizes[cid] < 2:
                continue
            cm = lab == cid
            px = out[cm, :3]
            # Must contain bright amethyst/violet/silver VFX pixels
            is_vfx = ((px[:, 0] >= 135) & (px[:, 2] >= 190)) | ((px[:, 0] >= 200) & (px[:, 1] >= 200) & (px[:, 2] >= 220))
            if is_vfx.any():
                keep.add(cid)
        out[~np.isin(lab, list(keep))] = 0
    ys, xs = np.where(out[:, :, 3] == 255)
    return out[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1] if len(ys) else out


def composite_walk_swap_legs(upper_ref: np.ndarray, swap_spr: np.ndarray, pal_rgb: np.ndarray, bob_dy: int = 0) -> np.ndarray:
    """
    Keep upper_ref's exact locked head/scarf/arms/twin daggers (y < split_y) while grafting
    swap_spr's genuine drawn opposite-stride legs & boots (y >= split_y) seamlessly at belt/hip line!
    Guarantees 0 missing daggers and 0 upper-body flicker when swap tucked an arm in tight 3-up frames.
    """
    uh, uw = upper_ref.shape[:2]
    sh, sw = swap_spr.shape[:2]

    # Measure head horizontal center (y=0..18 hair dome — 100% identical width on both sprites, unaffected by arms/scarf!)
    def head_cx(a: np.ndarray) -> float:
        row_band = a[0:20, :, 3] == 255
        _, xs = np.where(row_band)
        return float(xs.min() + xs.max()) / 2.0 if len(xs) else a.shape[1] / 2.0

    ucx = head_cx(upper_ref)
    scx = head_cx(swap_spr)

    # Work on generous 140x140 canvas with shared ground y=126 and head x=70
    CW, CH, GY, CX = 140, 140, 126, 70
    can_u = np.zeros((CH, CW, 4), dtype=np.uint8)
    can_s = np.zeros((CH, CW, 4), dtype=np.uint8)

    ux0 = int(round(CX - ucx))
    uy0 = GY - uh - bob_dy
    can_u[uy0 : uy0 + uh, ux0 : ux0 + uw] = upper_ref

    sx0 = int(round(CX - scx))
    sy0 = GY - sh
    can_s[sy0 : sy0 + sh, sx0 : sx0 + sw] = swap_spr

    # Clean hip split right below the belt pouches (bottom 26 rows = thighs + strapped boots ONLY)
    split_y = GY - 26
    out = np.zeros((CH, CW, 4), dtype=np.uint8)
    out[:split_y, :] = can_u[:split_y, :]
    # Below split_y: take swap_spr's opposite-stride legs strictly inside the leg column [CX-18 : CX+24]
    # (never copy swap_spr's low-left dagger tip below the belt!)
    leg_x0, leg_x1 = CX - 18, CX + 24
    out[split_y:, leg_x0:leg_x1] = can_s[split_y:, leg_x0:leg_x1]
    # Keep upper_ref's single low-left dagger & violet hip flap outside the leg column
    out[split_y:, :leg_x0] = can_u[split_y:, :leg_x0]
    out[split_y:, leg_x1:] = can_u[split_y:, leg_x1:]

    # Clean seam at split_y (ensure connected #28150c outline & 1 connected component)
    out = keep_clean_components(out, loose=False)
    op = out[:, :, 3] == 255
    eroded = ndimage.binary_erosion(op, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]]))
    out[op & (~eroded), :3] = (40, 21, 12)
    return restore_dyes_clean(out, pal_rgb)


def place_centered_canvas(
    frames: list[np.ndarray],
    cw: int,
    ch: int,
    anchor_x: int,
    foot_y: int,
    body_ref_cx: float | None = None,
    loose: bool = False,
) -> list[Image.Image]:
    """Place list of 1x RGBA numpy frames onto shared canvas pinning bottom boots to foot_y (inclusive) & torso cx to anchor_x."""
    placed: list[Image.Image] = []
    for f in frames:
        h, w = f.shape[:2]
        op = f[:, :, 3] == 255
        if loose:
            # Find main body component (so wide slash arc doesn't shift character off center or push feet above ground!)
            lab, n = ndimage.label(op)
            sizes = np.bincount(lab.ravel())
            sizes[0] = 0
            body_op = lab == int(sizes.argmax())
            # Strip bright VFX pixels from body_op to find TRUE feet & torso center!
            rgb = f[:, :, :3]
            is_vfx = (
                ((rgb[:, :, 0] >= 220) & (rgb[:, :, 1] >= 220) & (rgb[:, :, 2] >= 235))
                | ((rgb[:, :, 0] >= 135) & (rgb[:, :, 2] >= 220) & (rgb[:, :, 1] <= 125))
            )
            char_only = body_op & (~is_vfx)
            ys_c, xs_c = np.where(char_only)
            foot_row = int(ys_c.max())
            # Torso/head center (top 38 rows of character, excluding wide arms/scarf via dense core)
            top_y = int(ys_c.min())
            head_band = char_only[top_y : min(h, top_y + 34), :]
            col_s = head_band.sum(axis=0)
            dense = np.where(col_s >= max(6, int(col_s.max() * 0.45)))[0]
            cx = float(dense.min() + dense.max()) / 2.0 if len(dense) else float(xs_c.min() + xs_c.max()) / 2.0
        else:
            ys_c, xs_c = np.where(op)
            foot_row = int(ys_c.max())
            # Place horizontally by head center (y=0..22 hair dome) so body never trembles horizontally while boots stride!
            top_y = int(ys_c.min())
            head_band = op[top_y : min(h, top_y + 22), :]
            _, hxs = np.where(head_band)
            cx = float(hxs.min() + hxs.max()) / 2.0 if len(hxs) else w / 2.0

        dx = int(round(anchor_x - cx))
        dy = foot_y - foot_row
        can = np.zeros((ch, cw, 4), dtype=np.uint8)
        # Safe clipped paste
        sx0 = max(0, -dx)
        sy0 = max(0, -dy)
        dx0 = max(0, dx)
        dy0 = max(0, dy)
        copy_w = min(w - sx0, cw - dx0)
        copy_h = min(h - sy0, ch - dy0)
        if copy_w > 0 and copy_h > 0:
            can[dy0 : dy0 + copy_h, dx0 : dx0 + copy_w] = f[sy0 : sy0 + copy_h, sx0 : sx0 + copy_w]
        placed.append(Image.fromarray(can, "RGBA"))
    return placed


def extract_b_clean(painting: Path, out_dir: Path, pal_rgb: np.ndarray, target_h: float = 95.0) -> list[np.ndarray]:
    """Extract 2-up slash in-between sheet (b1, b2) honoring exact native detected pixel pitch via valley split."""
    import extract_3up_assassin as ex

    im = Image.open(painting).convert("RGB")
    arr = np.array(im)
    fg = ~ex.is_green_bg(arr)
    H, W = arr.shape[:2]
    # Find minimum column-density valley near center W/2
    col_counts = fg.sum(axis=0)
    nom = W // 2
    lo_x, hi_x = nom - int(W * 0.12), nom + int(W * 0.12)
    seg = col_counts[lo_x : hi_x + 1]
    cands = np.where(seg == int(seg.min()))[0] + lo_x
    mid_x = int(cands[np.argmin(np.abs(cands - nom))])
    bounds = [(0, mid_x), (mid_x, W)]

    mains = []
    for zx0, zx1 in bounds:
        zfg = fg[:, zx0:zx1]
        lab, n = ndimage.label(zfg)
        sizes = np.bincount(lab.ravel())
        sizes[0] = 0
        cid = int(sizes.argmax())
        m = lab == cid
        ys, xs = np.where(m)
        mains.append((float(xs.mean() + zx0), int(xs.min() + zx0), int(ys.min()), int(xs.max() + zx0), int(ys.max()), m))

    # Calibrate shared pitch: use native median detected pitch, bounded near upright body height
    pitches = [ex.find_pitch_and_phase(arr[y0 : y1 + 1, x0 : x1 + 1], target_h)[0] for _, x0, y0, x1, y1, _ in mains]
    shared_p = float(np.median(pitches))
    # Guard against tall overhead VFX on b2 skewing height: use b1 (coil, ~92..96px) as sanity anchor
    b1_h = (mains[0][4] - mains[0][2] + 1) / shared_p
    if b1_h < target_h - 8.0 or b1_h > target_h + 6.0:
        shared_p = (mains[0][4] - mains[0][2] + 1) / (target_h - 1.0)
    print(f"[b_clean] detected pitches={[round(p,2) for p in pitches]} -> shared_p={shared_p:.3f} (b1_h={(mains[0][4]-mains[0][2]+1)/shared_p:.1f})")

    out_dir.mkdir(parents=True, exist_ok=True)
    res = []
    for i, ((_, x0, y0, x1, y1, m), (zx0, zx1)) in enumerate(zip(mains, bounds), 1):
        zone_fg = fg[:, zx0:zx1]
        zys, zxs = np.where(zone_fg)
        bx0, by0, bx1, by1 = zx0 + int(zxs.min()), int(zys.min()), zx0 + int(zxs.max()), int(zys.max())
        crop = arr[by0 : by1 + 1, bx0 : bx1 + 1]
        cm = fg[by0 : by1 + 1, bx0 : bx1 + 1]
        gray = crop.astype(np.float32).mean(axis=2)
        gx = np.abs(np.diff(gray, axis=1)).mean(axis=0)
        gy = np.abs(np.diff(gray, axis=0)).mean(axis=1)

        def best_ph(sig, p):
            bp, bs = 0.0, -1.0
            for ph in np.linspace(0, p, 30, endpoint=False):
                ii = np.round(np.arange(ph, len(sig), p)).astype(int)
                ii = ii[(ii >= 0) & (ii < len(sig))]
                if len(ii):
                    s = float(sig[ii].mean())
                    if s > bs:
                        bs, bp = s, ph
            return bp

        spr = ex.sample_figure_1x(crop, cm, shared_p, best_ph(gx, shared_p), best_ph(gy, shared_p), pal_rgb, keep_dyes=False, loose=True)
        spr = keep_clean_components(spr, loose=True)
        Image.fromarray(spr).save(out_dir / f"b{i}.png")
        print(f"  b{i}: {spr.shape[1]}x{spr.shape[0]}")
        res.append(spr)
    return res


def assemble_dir(d: str, graft_swap_upper: bool = True) -> dict:
    sys.path.insert(0, str(ROOT / "scripts"))
    import extract_3up_assassin as ex

    pal_rgb, pal_set = load_palette()
    vfx_set = pal_set | {tuple(int(x) for x in row) for row in VFX_SLASH_TONES}

    base = ROOT / f"art/assassin/anim_{d}"
    master = np.array(Image.open(ROOT / f"art/assassin/views/view-{d}/assassin_{d}.png").convert("RGBA"))
    master_h = master.shape[0]

    # --- 1. IDLE_BREATH (4f: sprite, a1, a2, a3 -> 112x112, anchor=(56, 105), foot_y=104) ---
    idle_gen = base / "idle_breath/gen-k/generated.jpg"
    idle_a_dir = base / "idle_breath/a_exact"
    ex.extract_sheet(idle_gen, idle_a_dir, "a", target_h=float(master_h), keep_dyes=False, count=3, rows=1, loose=False)
    a_idle = [
        keep_clean_components(restore_dyes_clean(np.array(Image.open(idle_a_dir / f"a{i}.png").convert("RGBA")), pal_rgb), loose=False)
        for i in (1, 2, 3)
    ]
    # On S idle_breath, adjacent dagger tips touched in the 3-up sheet clipping a1/a2's right dagger;
    # splice master's exact unclipped right-hand dagger cleanly onto any S idle frame narrower than 79px (0-credit!)
    if d == "s":
        def fix_s_idle_daggers(cand: np.ndarray, ref_m: np.ndarray) -> np.ndarray:
            ch, cw = cand.shape[:2]
            rh, rw = ref_m.shape[:2]
            def hcx(a: np.ndarray) -> float:
                _, xs = np.where(a[0:20, :, 3] == 255)
                return float(xs.min() + xs.max()) / 2.0
            CW, CH, GY, CX = 120, 120, 110, 60
            cu = np.zeros((CH, CW, 4), dtype=np.uint8)
            cr = np.zeros((CH, CW, 4), dtype=np.uint8)
            ux0, uy0 = int(round(CX - hcx(cand))), GY - ch
            rx0, ry0 = int(round(CX - hcx(ref_m))), GY - rh
            cu[uy0 : uy0 + ch, ux0 : ux0 + cw] = cand
            cr[ry0 : ry0 + rh, rx0 : rx0 + rw] = ref_m
            # Restore unclipped right-hand dagger zone (x >= CX + 19, y = GY-52..GY-24) from master aligned vertically to breath lift
            dy_lift = ch - rh
            out = cu.copy()
            # Clear stray neighbor dagger tip sticking out far-left above left dagger (x < CX - 26, y = GY-48..GY-30) if detached from scarf
            out[GY - 52 : GY - 22, CX + 19 :] = cr[GY - 52 + dy_lift : GY - 22 + dy_lift, CX + 19 :]
            # Also restore clean left-hand dagger zone (x <= CX - 20, y = GY-44..GY-20) so neighbor tip never clings to scarf!
            out[GY - 44 : GY - 20, : CX - 20] = cr[GY - 44 + dy_lift : GY - 20 + dy_lift, : CX - 20]
            out = keep_clean_components(out, loose=False)
            op = out[:, :, 3] == 255
            eroded = ndimage.binary_erosion(op, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]]))
            out[op & (~eroded), :3] = (40, 21, 12)
            return restore_dyes_clean(out, pal_rgb)
        a_idle = [fix_s_idle_daggers(im, master) for im in a_idle]
    # On N idle_breath, k3 lowered the raised left reverse-grip arm -> cycle smoothly [master, a1, a2, a1] keeping arm 100% locked!
    if d == "n":
        idle_raw = [master, a_idle[0], a_idle[1], a_idle[0]]
    else:
        idle_raw = [master, a_idle[0], a_idle[1], a_idle[2]]
    idle_frames = place_centered_canvas(idle_raw, 112, 112, 56, 104, loose=False)
    idle_out = ROOT / f"art/assassin/anim/idle_breath/{d}"
    idle_out.mkdir(parents=True, exist_ok=True)
    for idx, im in enumerate(idle_frames):
        im.save(idle_out / f"f{idx}.png")

    # --- 2. ASSASSIN_WALK (6f: a1, a2, a3, s1, s2, s3 -> 112x112, anchor=(56, 105), foot_y=104) ---
    walk_a_dir = base / "assassin_walk/a_exact"
    walk_s_gen = base / "assassin_walk/gen-s/generated.jpg"
    walk_s_dir = base / "assassin_walk/s_exact"
    ex.extract_sheet(base / "assassin_walk/gen-k/generated.jpg", walk_a_dir, "a", target_h=float(master_h), keep_dyes=True, count=3, rows=1, loose=False)
    ex.extract_sheet(walk_s_gen, walk_s_dir, "s", target_h=float(master_h), keep_dyes=True, count=3, rows=1, loose=False)

    walk_a_clean = []
    for i in (1, 2, 3):
        arr = np.array(Image.open(walk_a_dir / f"a{i}.png").convert("RGBA"))
        arr = strip_bottom_bar_1x(arr)
        arr = keep_clean_components(restore_dyes_clean(arr, pal_rgb), loose=False)
        walk_a_clean.append(arr)

    walk_s_clean = []
    for i in (1, 2, 3):
        arr = np.array(Image.open(walk_s_dir / f"s{i}.png").convert("RGBA"))
        arr = strip_bottom_bar_1x(arr)
        arr = keep_clean_components(restore_dyes_clean(arr, pal_rgb), loose=False)
        if graft_swap_upper:
            ref_u = walk_a_clean[i - 1]
            # On SE, swap tucked the raised dagger; graft swap's drawn legs onto walk_a's dual-dagger upper body
            if d == "se" and arr.shape[1] < ref_u.shape[1] - 5:
                print(f"[{d.upper()} walk s{i}] Grafting drawn opposite-stride legs ({arr.shape[1]}x{arr.shape[0]}) onto locked upper body ({ref_u.shape[1]}x{ref_u.shape[0]})")
                arr = composite_walk_swap_legs(ref_u, arr, pal_rgb, bob_dy=(1 if i == 2 else 0))
        walk_s_clean.append(arr)

    # On S & NE walk, adjacent daggers touched in walk_k leaving tiny neighbor tips on walk_a, whereas walk_s has 100% unclipped dual daggers!
    # Graft all 3 walk_a frames' genuine drawn legs cleanly onto walk_s's spotless dual-dagger upper body!
    if d in ("s", "ne"):
        for idx_w in range(3):
            print(f"[{d.upper()} walk a{idx_w+1}] Grafting drawn a{idx_w+1} legs ({walk_a_clean[idx_w].shape[1]}x{walk_a_clean[idx_w].shape[0]}) onto unclipped dual-dagger upper body ({walk_s_clean[idx_w].shape[1]}x{walk_s_clean[idx_w].shape[0]})")
            walk_a_clean[idx_w] = composite_walk_swap_legs(walk_s_clean[idx_w], walk_a_clean[idx_w], pal_rgb, bob_dy=(1 if idx_w == 1 else 0))

    walk_frames = place_centered_canvas(walk_a_clean + walk_s_clean, 112, 112, 56, 104, loose=False)
    walk_out = ROOT / f"art/assassin/anim/assassin_walk/{d}"
    walk_out.mkdir(parents=True, exist_ok=True)
    for idx, im in enumerate(walk_frames):
        im.save(walk_out / f"f{idx}.png")

    # --- 3. ECLIPSE_SLASH (8f: a1, b1, a2, a3, a4, b2, a5, a6 -> 192x176, anchor=(96, 165), foot_y=164) ---
    slash_a_dir = base / "eclipse_slash/a_exact"
    slash_b_gen = base / "eclipse_slash/gen-b/generated.jpg"
    slash_b_dir = base / "eclipse_slash/b_clean"
    ex.extract_sheet(base / "eclipse_slash/gen-k/generated.jpg", slash_a_dir, "a", target_h=float(master_h), keep_dyes=False, count=6, rows=2, loose=True)
    b_list = extract_b_clean(slash_b_gen, slash_b_dir, pal_rgb, target_h=float(master_h))

    # Enforce strict 1 connected component on calm start (a1) and calm recovery (a6) so zero stray sparks ever linger!
    a_list = [
        keep_clean_components(np.array(Image.open(slash_a_dir / f"a{i}.png").convert("RGBA")), loose=(i not in (1, 6)))
        for i in range(1, 7)
    ]
    slash_seq = [a_list[0], b_list[0], a_list[1], a_list[2], a_list[3], b_list[1], a_list[4], a_list[5]]
    slash_frames = place_centered_canvas(slash_seq, 192, 176, 96, 164, loose=True)
    slash_out = ROOT / f"art/assassin/anim/eclipse_slash/{d}"
    slash_out.mkdir(parents=True, exist_ok=True)
    for idx, im in enumerate(slash_frames):
        im.save(slash_out / f"f{idx}.png")

    # Audit every frame strictly!
    report = {}
    for anim_name, flist, allowed_set, loose in [
        ("idle_breath", idle_frames, pal_set, False),
        ("assassin_walk", walk_frames, pal_set, False),
        ("eclipse_slash", slash_frames, vfx_set, True),
    ]:
        off_tot = 0
        semi_tot = 0
        max_comp = 0
        min_m = [999, 999, 999, 999]
        for im in flist:
            a = np.array(im)
            op = a[:, :, 3] == 255
            semi_tot += int(((a[:, :, 3] > 0) & (a[:, :, 3] < 255)).sum())
            _, nc = ndimage.label(op)
            max_comp = max(max_comp, nc)
            for c in np.unique(a[op, :3].reshape(-1, 3), axis=0):
                if tuple(int(x) for x in c) not in allowed_set:
                    off_tot += 1
            ys, xs = np.where(op)
            if len(ys):
                m = (int(xs.min()), int(ys.min()), im.width - 1 - int(xs.max()), im.height - 1 - int(ys.max()))
                for k in range(4):
                    min_m[k] = min(min_m[k], m[k])
        report[anim_name] = {
            "frames": len(flist),
            "off_palette": off_tot,
            "semi_alpha": semi_tot,
            "max_components": max_comp,
            "min_margins": tuple(min_m),
        }
        print(f"AUDIT [{d.upper()} {anim_name}]: {report[anim_name]}")

    return report


def render_se_preview() -> None:
    REVIEW_DIR.mkdir(parents=True, exist_ok=True)
    # 1. Strip sheet (all 3 SE animations stacked vertically at 2x with yellow ground & cyan crown lines!)
    clips = [
        ("SE IDLE_BREATH (4f, 1360ms = [340,320,380,320], drawn organic breath + scarf wave + dagger sheen)",
         "art/assassin/anim/idle_breath/se", 4, 112, 112, 104, [340, 320, 380, 320], ["f0 (master)", "f1 (inhale)", "f2 (peak glint)", "f3 (exhale)"]),
        ("SE ASSASSIN_WALK (6f, 540ms = [90x6], grounded stealth-stride, 0 airborne, 0 stray dye)",
         "art/assassin/anim/assassin_walk/se", 6, 112, 112, 104, [90, 90, 90, 90, 90, 90], ["f0 R-contact", "f1 R-pass", "f2 R-push", "f3 L-contact", "f4 L-pass", "f5 L-push"]),
        ("SE ECLIPSE_SLASH (8f, 750ms, f3 PEAK 155ms -> SNAP -> f4 RELEASE X-SLASH 130ms)",
         "art/assassin/anim/eclipse_slash/se", 8, 184, 160, 150, [65, 70, 80, 155, 130, 95, 80, 75], ["f0 ready", "f1 b1 coil", "f2 wind-up", "f3 PEAK*", "f4 RELEASE*", "f5 b2 shatter", "f6 follow", "f7 recover"]),
    ]

    # Save individual 3x animated GIFs + combined crisp 2x strip PNG!
    max_w = max(cnt * cw for _, _, cnt, cw, _, _, _, _ in clips) * 2 + 24
    tot_h = sum(ch * 2 + 36 for _, _, _, _, ch, _, _, _ in clips) + 16
    sheet = Image.new("RGB", (max_w, tot_h), (22, 24, 34))
    dr = ImageDraw.Draw(sheet)

    cy = 10
    for title, folder, cnt, cw, ch, fy, durs, labels in clips:
        dr.text((12, cy), title, fill=(255, 232, 160))
        cy += 20
        gif_frames = []
        for i in range(cnt):
            im = Image.open(f"{folder}/f{i}.png").convert("RGBA")
            # Strip paste at 2x
            ox = 12 + i * cw * 2
            bg = Image.new("RGB", (cw * 2, ch * 2), (42, 46, 60))
            up2 = im.resize((cw * 2, ch * 2), Image.Resampling.NEAREST)
            bg.paste(up2, (0, 0), up2)
            sheet.paste(bg, (ox, cy))
            dr.rectangle([ox, cy, ox + cw * 2 - 1, cy + ch * 2 - 1], outline=(70, 76, 98))
            dr.line([(ox, cy + fy * 2), (ox + cw * 2 - 1, cy + fy * 2)], fill=(255, 224, 60), width=1)
            dr.line([(ox, cy + (fy - 95) * 2), (ox + cw * 2 - 1, cy + (fy - 95) * 2)], fill=(90, 210, 255), width=1)
            col_lbl = (255, 160, 255) if "*" in labels[i] else (210, 225, 245)
            dr.rectangle([ox + 3, cy + 3, ox + 110, cy + 17], fill=(16, 18, 26))
            dr.text((ox + 6, cy + 5), labels[i], fill=col_lbl)

            # 3x GIF frame on clean stone-plaza tone
            gbg = Image.new("RGB", (cw * 3, ch * 3), (212, 204, 186))
            up3 = im.resize((cw * 3, ch * 3), Image.Resampling.NEAREST)
            gbg.paste(up3, (0, 0), up3)
            gdr = ImageDraw.Draw(gbg)
            gdr.line([(0, fy * 3), (cw * 3 - 1, fy * 3)], fill=(175, 164, 144), width=1)
            gif_frames.append(gbg)

        slug = Path(folder).parent.name
        gif_path = REVIEW_DIR / f"se_{slug}_3x.gif"
        gif_frames[0].save(
            gif_path,
            save_all=True,
            append_images=gif_frames[1:],
            duration=durs,
            loop=0,
            disposal=2,
        )
        print(f"Saved animated preview GIF: {gif_path}")
        cy += ch * 2 + 16

    strip_path = REVIEW_DIR / "assassin_se_stage3_strip_2x.png"
    sheet.save(strip_path, optimize=True)
    print(f"Saved SE Stage 3 review strip: {strip_path} ({sheet.width}x{sheet.height})")


def render_5dir_audit_sheets() -> None:
    """Render 3 full 5-direction review contact sheets (idle 4x5, walk 6x5, slash 8x5) at 2x for strict visual audit."""
    REVIEW_DIR.mkdir(parents=True, exist_ok=True)
    dirs = ["s", "se", "e", "ne", "n"]
    specs = [
        ("idle_breath",   "assassin_idle_5dir_2x.png",  4, 112, 112, 104, 2),
        ("assassin_walk", "assassin_walk_5dir_2x.png",  6, 112, 112, 104, 2),
        ("eclipse_slash", "assassin_slash_5dir_2x.png", 8, 192, 176, 164, 1),
    ]
    for anim, out_name, cols, cw, ch, fy, sc in specs:
        w = 48 + cols * cw * sc + 8
        h = 28 + 5 * ch * sc + 8
        sh = Image.new("RGB", (w, h), (22, 24, 34))
        dr = ImageDraw.Draw(sh)
        dr.text((10, 6), f"ASSASSIN 5-DIR AUDIT: {anim.upper()} ({cols} cols x 5 rows, yellow=ground, cyan=95px crown)", fill=(255, 232, 160))
        for r, d in enumerate(dirs):
            ry = 28 + r * ch * sc
            dr.text((8, ry + (ch * sc) // 2 - 6), d.upper(), fill=(180, 220, 255))
            for c in range(cols):
                ox = 48 + c * cw * sc
                im = Image.open(ROOT / f"art/assassin/anim/{anim}/{d}/f{c}.png").convert("RGBA")
                bg = Image.new("RGB", (cw * sc, ch * sc), (42, 46, 60))
                up = im.resize((cw * sc, ch * sc), Image.Resampling.NEAREST) if sc > 1 else im
                bg.paste(up, (0, 0), up)
                sh.paste(bg, (ox, ry))
                dr.rectangle([ox, ry, ox + cw * sc - 1, ry + ch * sc - 1], outline=(68, 74, 96))
            dr.line([(48, ry + fy * sc), (48 + cols * cw * sc - 1, ry + fy * sc)], fill=(255, 224, 60), width=1)
            dr.line([(48, ry + (fy - 95) * sc), (48 + cols * cw * sc - 1, ry + (fy - 95) * sc)], fill=(90, 210, 255), width=1)
        out_p = REVIEW_DIR / out_name
        sh.save(out_p, optimize=True)
        print(f"Saved 5-dir audit sheet: {out_p} ({sh.width}x{sh.height})")


if __name__ == "__main__":
    dirs = sys.argv[1:] or ["se"]
    for d in dirs:
        assemble_dir(d.lower())
    if len(dirs) == 1 and dirs[0].lower() == "se":
        render_se_preview()
    elif len(dirs) >= 5:
        render_5dir_audit_sheets()
