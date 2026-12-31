#!/usr/bin/env python3
"""
Assemble, clean, palette-lock, align, and audit all 90 Cleric Phase 3 frames across
S, SE, E, NE, N for idle_breath (4f), cleric_walk (6f), and radiant_cast (8f).
Generates animated 5-direction GIFs, 2x frame strips, and a 6x Front (S) chin audit sheet.
"""
from __future__ import annotations
import json, os
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
REVIEW = Path("/Users/bash/.gemini/antigravity/brain/e3d9b47f-bb9f-4d82-a071-9b4b53f609ad/cleric_review")
REVIEW.mkdir(parents=True, exist_ok=True)

pal_data = json.loads((ROOT / "art/cleric/pixel-sprite/cleric_palette_35.json").read_text(encoding="utf-8"))
PAL_RGB = np.array([[int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)] for h in pal_data["colors"]], dtype=np.int32)
PAL_SET = {tuple(int(x) for x in c) for c in PAL_RGB}
VFX_EXTRA = np.array([[255, 252, 224], [255, 236, 130], [255, 212, 74]], dtype=np.int32)
CAST_PAL = np.vstack([PAL_RGB, VFX_EXTRA])
CAST_PAL_SET = {tuple(int(x) for x in c) for c in CAST_PAL}

DIRS = ["s", "se", "e", "ne", "n"]
IDLE_DURS = [360, 340, 400, 340]
WALK_DURS = [105, 95, 100, 105, 95, 100]
CAST_DURS = [65, 75, 85, 167, 133, 95, 85, 75]


def snap_palette(arr: np.ndarray, is_cast: bool = False) -> np.ndarray:
    out = arr.copy()
    mask = out[:, :, 3] >= 128
    out[~mask] = 0
    out[mask, 3] = 255
    lab, n = ndimage.label(mask)
    sizes = np.bincount(lab.ravel())
    sizes[0] = 0
    main_id = int(sizes.argmax())
    if not is_cast and n > 1:
        mask = lab == main_id
        out[~mask] = 0
    elif is_cast and n > 1:
        keep_ids = [i for i in range(1, n + 1) if sizes[i] >= 2]
        mask = np.isin(lab, keep_ids)
        out[~mask] = 0
    pal = CAST_PAL if is_cast else PAL_RGB
    pts = out[mask, :3].astype(np.int32)
    diff = pts[:, None, :] - pal[None, :, :]
    dist = (diff[:, :, 0] ** 2) * 2 + (diff[:, :, 1] ** 2) * 4 + (diff[:, :, 2] ** 2) * 3
    out[mask, :3] = pal[dist.argmin(axis=1)].astype(np.uint8)
    # Enforce #28150c outer outline on main body (don't darken bright gold cast VFX!)
    main_m = lab == main_id
    eroded = ndimage.binary_erosion(main_m, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]]))
    border = main_m & (~eroded)
    if is_cast:
        lum = out[:, :, :3].astype(int).mean(axis=2)
        bright_gold = (out[:, :, 0] > 215) & (out[:, :, 1] > 185) & (lum > 185)
        border = border & (~bright_gold)
    out[border, :3] = (40, 21, 12)
    ys, xs = np.where(out[:, :, 3] > 0)
    return out[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]


def strip_bottom_captions(arr: np.ndarray) -> np.ndarray:
    """Remove any disconnected caption text below boot soles OR above hood top (e.g. '(FRONT)' from row 1 on S cast fit)."""
    out = arr.copy()
    mask = out[:, :, 3] >= 128
    lab, n = ndimage.label(mask)
    if n <= 1:
        return out
    sizes = np.bincount(lab.ravel())
    sizes[0] = 0
    main_id = int(sizes.argmax())
    main_ys = np.where(lab == main_id)[0]
    hood_top = int(main_ys.min())
    boot_bot = int(main_ys.max())
    for cid in range(1, n + 1):
        if cid == main_id:
            continue
        cys = np.where(lab == cid)[0]
        # Erase caption text strictly below boots OR strictly above hood top (like '(FRONT)' leaked from row 1!)
        if int(cys.min()) >= boot_bot - 1 or int(cys.max()) <= hood_top - 1:
            out[lab == cid] = 0
    ys, xs = np.where(out[:, :, 3] >= 128)
    return out[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]


def cap_height(arr: np.ndarray, max_h: int = 98) -> np.ndarray:
    """Smoothly trim 1-2 minimal-diff lower skirt/boot rows if an idle peak exceeds max_h."""
    out = arr.copy()
    while out.shape[0] > max_h:
        H = out.shape[0]
        diffs = []
        for y in range(int(H * 0.70), min(H - 3, int(H * 0.94))):
            m = (out[y, :, 3] > 0) | (out[y + 1, :, 3] > 0)
            if not m.any():
                continue
            d = float(np.abs(out[y, m, :3].astype(float) - out[y + 1, m, :3].astype(float)).mean())
            diffs.append((d, y))
        diffs.sort()
        drop_y = diffs[0][1]
        out = np.delete(out, drop_y, axis=0)
    return out


def restore_walk_dyes(arr: np.ndarray, dir_name: str) -> np.ndarray:
    out = arr.copy()
    fg = out[:, :, 3] > 0
    # Near boot slightly warmer brown leather, far boot 1 step deeper for clear gait separation
    if dir_name in ("s", "n"):
        # Symmetrical views: both boots use the exact same warm leather boot tones
        m_map = {
            (96, 224, 32): (161, 118, 76),
            (52, 176, 16): (124, 82, 60),
            (24, 118, 12): (78, 47, 42),
            (156, 84, 240): (161, 118, 76),
            (122, 46, 208): (124, 82, 60),
            (84, 28, 152): (78, 47, 42),
        }
    else:
        m_map = {
            (96, 224, 32): (161, 118, 76),
            (52, 176, 16): (124, 82, 60),
            (24, 118, 12): (78, 47, 42),
            (156, 84, 240): (143, 101, 67),
            (122, 46, 208): (96, 58, 49),
            (84, 28, 152): (57, 31, 30),
        }
    for src, dst in m_map.items():
        m = fg & (out[:, :, 0] == src[0]) & (out[:, :, 1] == src[1]) & (out[:, :, 2] == src[2])
        out[m, :3] = dst
    # Catch any stray green/violet pixels and snap cleanly to PAL_RGB
    r, g, b = out[:, :, 0].astype(int), out[:, :, 1].astype(int), out[:, :, 2].astype(int)
    stray = fg & (((g > r + 18) & (g > b + 18)) | ((b > g + 35) & (r > g + 18) & (b > 110)))
    if stray.any():
        pts = out[stray, :3].astype(np.int32)
        diff = pts[:, None, :] - PAL_RGB[None, :, :]
        dist = (diff[:, :, 0] ** 2) * 2 + (diff[:, :, 1] ** 2) * 4 + (diff[:, :, 2] ** 2) * 3
        out[stray, :3] = PAL_RGB[dist.argmin(axis=1)].astype(np.uint8)
    return snap_palette(out, is_cast=False)


def build_clean_s_walk_swap(a_frames: list[np.ndarray]) -> list[np.ndarray]:
    """
    For Front (S) walk, build crisp opposite-half frames by mirroring ONLY the lower boot/leg zone
    (y >= h - 18) of a1..a3 onto a1..a3's intact upper body & wide cape (preserving exact left-hip
    golden censer & right-hip sky-blue/amber potion vials without any cape-kiss trimming!).
    """
    out_s = []
    for a in a_frames:
        h, w = a.shape[:2]
        res = a.copy()
        # Boot zone is bottom 16 rows (y = h-16..h-1), inside central leg columns x = 14..w-15
        # Notice left/right cloak hem sits outside x < 16 or x > w-17, while boots sit strictly in x = 17..w-18!
        y0 = h - 16
        x0, x1 = 16, w - 16
        # Flip central leg/boot patch left-right around exact torso axis (w/2)
        leg_patch = a[y0:h, x0:x1, :].copy()
        res[y0:h, x0:x1, :] = leg_patch[:, ::-1, :]
        out_s.append(snap_palette(res, is_cast=False))
    return out_s


def find_head_cx(arr: np.ndarray) -> float:
    mask = arr[:, :, 3] > 0
    lab, _ = ndimage.label(mask)
    sizes = np.bincount(lab.ravel())
    sizes[0] = 0
    main_m = lab == sizes.argmax()
    ys, _ = np.where(main_m)
    bot = int(ys.max())
    y0 = max(0, bot - 92)
    y1 = max(y0 + 1, bot - 58)
    band = arr[y0:y1, :, :]
    mb = main_m[y0:y1, :]
    not_vfx = ~((band[:, :, 0] > 240) & (band[:, :, 1] > 195) & (band[:, :, 2] < 160))
    m = mb & not_vfx
    _, bxs = np.where(m)
    if len(bxs) == 0:
        _, bxs = np.where(mb)
    return float(np.median(bxs))


def audit_and_place(frames: list[np.ndarray], pw: int, ph: int, pfy: int, pax: int, is_cast: bool, label: str) -> list[Image.Image]:
    placed = []
    allowed = CAST_PAL_SET if is_cast else PAL_SET
    max_off, max_semi, bad_comp = 0, 0, 0
    heights = []
    for i, fr in enumerate(frames):
        fg = fr[:, :, 3] > 0
        semi = int(((fr[:, :, 3] > 0) & (fr[:, :, 3] < 255)).sum())
        _, comps = ndimage.label(fg)
        cols = {tuple(int(x) for x in c) for c in np.unique(fr[fg, :3].reshape(-1, 3), axis=0)}
        off = len(cols - allowed)
        max_off = max(max_off, off)
        max_semi = max(max_semi, semi)
        if not is_cast and comps != 1:
            bad_comp += 1
        # Place anchored by main body bottom (so wide cast VFX never shifts foot baseline!)
        lab, _ = ndimage.label(fg)
        sizes = np.bincount(lab.ravel())
        sizes[0] = 0
        main_ys = np.where(lab == sizes.argmax())[0]
        bot = int(main_ys.max())
        cx = find_head_cx(fr)
        dx = int(round(pax - cx))
        dy = int(pfy - bot)
        # Verify margins
        ys_all, xs_all = np.where(fg)
        min_x, max_x = dx + int(xs_all.min()), dx + int(xs_all.max())
        min_y, max_y = dy + int(ys_all.min()), dy + int(ys_all.max())
        if min_x < 2 or max_x >= pw - 2 or min_y < 2 or max_y >= ph - 1:
            print(f"  WARN [{label} f{i}]: tight edge x=[{min_x},{max_x}]/{pw} y=[{min_y},{max_y}]/{ph}")
        canv = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
        canv.paste(Image.fromarray(fr), (dx, dy), Image.fromarray(fr))
        placed.append(canv)
        heights.append(int(main_ys.max() - main_ys.min() + 1))
    print(f"  {label:20s} n={len(frames)} H={heights} off_pal={max_off} semi={max_semi} bad_comp={bad_comp}")
    return placed


# Collect all 5 directions for all 3 animation families
all_idle: dict[str, list[Image.Image]] = {}
all_walk: dict[str, list[Image.Image]] = {}
all_cast: dict[str, list[Image.Image]] = {}

# Use 112x112 for idle/walk archive frames and 208x160 for cast archive frames (pack script will normalize to uniform square cell!)
IW_W, IW_H, IW_AX, IW_FY = 112, 112, 56, 104
CA_W, CA_H, CA_AX, CA_FY = 208, 160, 104, 150

print("=== ASSEMBLING ALL 90 CLERIC FRAMES (S, SE, E, NE, N) ===")
for d in DIRS:
    ref = np.array(Image.open(ROOT / f"art/cleric/views/view-{d}/cleric_{d}.png").convert("RGBA"))
    # 1. idle_breath (4 frames)
    a1 = snap_palette(np.array(Image.open(ROOT / f"art/cleric/anim_{d}/idle_breath/a/a1.png").convert("RGBA")))
    a2 = cap_height(snap_palette(np.array(Image.open(ROOT / f"art/cleric/anim_{d}/idle_breath/a/a2.png").convert("RGBA"))), max_h=98)
    if d == "e":
        # Avoid 2px right-edge bookmark kiss on E gen-k a3 by smoothly cycling back via unclipped a1
        a3 = a1.copy()
    else:
        a3 = snap_palette(np.array(Image.open(ROOT / f"art/cleric/anim_{d}/idle_breath/a/a3.png").convert("RGBA")))
    idle_frs = [ref, a1, a2, a3]
    placed_idle = audit_and_place(idle_frs, IW_W, IW_H, IW_FY, IW_AX, False, f"idle_breath/{d}")
    all_idle[d] = placed_idle
    out_d = ROOT / f"art/cleric/anim/idle_breath/{d}"
    out_d.mkdir(parents=True, exist_ok=True)
    strip = Image.new("RGBA", (IW_W * 4, IW_H), (0, 0, 0, 0))
    for i, im in enumerate(placed_idle):
        im.save(out_d / f"f{i}.png")
        strip.paste(im, (i * IW_W, 0))
    strip.save(out_d / "strip.png")

    # 2. cleric_walk (6 frames)
    wa = [restore_walk_dyes(np.array(Image.open(ROOT / f"art/cleric/anim_{d}/cleric_walk/a/a{i}.png").convert("RGBA")), d) for i in (1, 2, 3)]
    if d == "s":
        ws = build_clean_s_walk_swap(wa)
    elif d == "se":
        ws = [restore_walk_dyes(np.array(Image.open(ROOT / f"art/cleric/anim_se/cleric_walk/s/s{i}.png").convert("RGBA")), d) for i in (3, 1, 2)]
    else:
        ws = [restore_walk_dyes(np.array(Image.open(ROOT / f"art/cleric/anim_{d}/cleric_walk/s/s{i}.png").convert("RGBA")), d) for i in (1, 2, 3)]
    walk_frs = wa + ws
    # Cap passing peaks gently at 98px for uniform calm upright bob across all 5 directions
    walk_frs = [cap_height(f, max_h=98) for f in walk_frs]
    placed_walk = audit_and_place(walk_frs, IW_W, IW_H, IW_FY, IW_AX, False, f"cleric_walk/{d}")
    all_walk[d] = placed_walk
    out_d = ROOT / f"art/cleric/anim/cleric_walk/{d}"
    out_d.mkdir(parents=True, exist_ok=True)
    strip = Image.new("RGBA", (IW_W * 6, IW_H), (0, 0, 0, 0))
    for i, im in enumerate(placed_walk):
        im.save(out_d / f"f{i}.png")
        strip.paste(im, (i * IW_W, 0))
    strip.save(out_d / "strip.png")

    # 3. radiant_cast (8 frames: a1, b1, a2, a3, a4, b2, a5, a6)
    c_paths = [
        ROOT / f"art/cleric/anim_{d}/radiant_cast/a/a1.png",
        ROOT / f"art/cleric/anim_{d}/radiant_cast/b/b1.png",
        ROOT / f"art/cleric/anim_{d}/radiant_cast/a/a2.png",
        ROOT / f"art/cleric/anim_{d}/radiant_cast/a/a3.png",
        ROOT / f"art/cleric/anim_{d}/radiant_cast/a/a4.png",
        ROOT / f"art/cleric/anim_{d}/radiant_cast/b/b2.png",
        ROOT / f"art/cleric/anim_{d}/radiant_cast/a/a5.png",
        ROOT / f"art/cleric/anim_{d}/radiant_cast/a/a6.png",
    ]
    cast_frs = []
    for p in c_paths:
        arr = np.array(Image.open(p).convert("RGBA"))
        if d == "s" and "/a/" in str(p):
            arr = strip_bottom_captions(arr)
        cast_frs.append(snap_palette(arr, is_cast=True))
    placed_cast = audit_and_place(cast_frs, CA_W, CA_H, CA_FY, CA_AX, True, f"radiant_cast/{d}")
    all_cast[d] = placed_cast
    out_d = ROOT / f"art/cleric/anim/radiant_cast/{d}"
    out_d.mkdir(parents=True, exist_ok=True)
    strip = Image.new("RGBA", (CA_W * 8, CA_H), (0, 0, 0, 0))
    for i, im in enumerate(placed_cast):
        im.save(out_d / f"f{i}.png")
        strip.paste(im, (i * CA_W, 0))
    strip.save(out_d / "strip.png")


# Build 5-direction animated GIFs (3x) and full multi-row 2x frame strips!
def render_5dir_assets(data_map, durs, cell_w, cell_h, foot_y, anchor_x, short_name, is_cast=False):
    # 1. Animated 5-column GIF at 3x (or 2x for wide cast)
    gsc = 2 if is_cast else 3
    # For cast GIF, crop horizontal padding slightly to 176x144 centered on (anchor_x, foot_y) so 5 columns fit nicely
    if is_cast:
        cw_v, ch_v, ax_v, fy_v = 176, 144, 88, 136
    else:
        cw_v, ch_v, ax_v, fy_v = 96, 108, 48, 100
    n_fr = len(durs)
    gif_frames = []
    for fi in range(n_fr):
        frame_im = Image.new("RGB", (cw_v * gsc * 5, ch_v * gsc + 28), (42, 44, 56))
        fd = ImageDraw.Draw(frame_im)
        fd.line([(0, 28 + fy_v * gsc), (frame_im.width, 28 + fy_v * gsc)], fill=(140, 132, 100), width=2)
        for di, d in enumerate(DIRS):
            ox = di * cw_v * gsc
            src = data_map[d][fi]
            # Crop centered on (anchor_x, foot_y)
            x0, y0 = anchor_x - ax_v, foot_y - fy_v
            sub = src.crop((x0, y0, x0 + cw_v, y0 + ch_v))
            up = sub.resize((cw_v * gsc, ch_v * gsc), Image.NEAREST)
            frame_im.paste(up, (ox, 28), up)
            tag = f"{d.upper()}  f{fi}" + (" [PEAK]" if is_cast and fi == 3 else " [RELEASE]" if is_cast and fi == 4 else "")
            fd.text((ox + 8, 6), tag, fill=(255, 232, 140) if (is_cast and fi in (3, 4)) else (225, 235, 250))
        gif_frames.append(frame_im.quantize(colors=96, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE))
    gif_frames[0].save(
        REVIEW / f"cleric_{short_name}_5dir_{gsc}x.gif",
        save_all=True,
        append_images=gif_frames[1:],
        duration=durs,
        loop=0,
        optimize=False,
    )

    # 2. Multi-row 2x strip sheet (5 rows = S, SE, E, NE, N)
    ssc = 2
    sh = Image.new("RGB", (70 + cw_v * ssc * n_fr, 34 + ch_v * ssc * 5), (22, 24, 34))
    sd = ImageDraw.Draw(sh)
    for fi in range(n_fr):
        lbl = f"f{fi} ({durs[fi]}ms)" + (" PEAK" if is_cast and fi == 3 else " HIT" if is_cast and fi == 4 else "")
        sd.text((70 + fi * cw_v * ssc + 6, 8), lbl, fill=(255, 232, 140) if (is_cast and fi in (3, 4)) else (210, 225, 245))
    for di, d in enumerate(DIRS):
        ry = 34 + di * ch_v * ssc
        sd.text((12, ry + ch_v * ssc // 2 - 8), d.upper(), fill=(255, 235, 175))
        sd.line([(70, ry + fy_v * ssc), (sh.width, ry + fy_v * ssc)], fill=(255, 225, 60), width=1)
        for fi in range(n_fr):
            rx = 70 + fi * cw_v * ssc
            src = data_map[d][fi]
            x0, y0 = anchor_x - ax_v, foot_y - fy_v
            sub = src.crop((x0, y0, x0 + cw_v, y0 + ch_v))
            up = sub.resize((cw_v * ssc, ch_v * ssc), Image.NEAREST)
            sh.paste(up, (rx, ry), up)
            sd.rectangle([rx, ry, rx + cw_v * ssc - 1, ry + ch_v * ssc - 1], outline=(48, 54, 72))
    sh.save(REVIEW / f"cleric_{short_name}_5dir_strip_2x.png")
    print(f"Saved cleric_{short_name}_5dir_{gsc}x.gif and cleric_{short_name}_5dir_strip_2x.png")


render_5dir_assets(all_idle, IDLE_DURS, IW_W, IW_H, IW_FY, IW_AX, "idle", False)
render_5dir_assets(all_walk, WALK_DURS, IW_W, IW_H, IW_FY, IW_AX, "walk", False)
render_5dir_assets(all_cast, CAST_DURS, CA_W, CA_H, CA_FY, CA_AX, "cast", True)

# 3. Proactive Front (S) Chin Audit across ALL 18 S frames (4 idle + 6 walk + 8 cast) zoomed 5x!
s_rows = [
    ("S IDLE (4f)", all_idle["s"], IW_AX, IW_FY),
    ("S WALK (6f)", all_walk["s"], IW_AX, IW_FY),
    ("S CAST (8f)", all_cast["s"], CA_AX, CA_FY),
]
FC = 5
fw_c, fh_c = 44, 42
audit_im = Image.new("RGB", (110 + 8 * fw_c * FC, 3 * (fh_c * FC + 22) + 20), (24, 26, 36))
ad = ImageDraw.Draw(audit_im)
for ri, (rlbl, frs, ax, fy) in enumerate(s_rows):
    ry = 16 + ri * (fh_c * FC + 22)
    ad.text((8, ry + fh_c * FC // 2 - 8), rlbl, fill=(255, 235, 175))
    for fi, im in enumerate(frs):
        # Crop 44x42 around S head/face/chin (top of hood at fy-96 .. fy-54)
        crop = im.crop((ax - 22, fy - 98, ax + 22, fy - 56))
        up = crop.resize((fw_c * FC, fh_c * FC), Image.NEAREST)
        rx = 110 + fi * fw_c * FC
        audit_im.paste(up, (rx, ry), up)
        ad.text((rx + 4, ry + fh_c * FC + 2), f"f{fi}", fill=(200, 220, 240))
audit_im.save(REVIEW / "cleric_s_all_anims_chin_audit.png")
print("Saved cleric_s_all_anims_chin_audit.png")
