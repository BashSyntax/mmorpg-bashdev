#!/usr/bin/env python3
"""
Pack the approved Prismatic Aether-Mage 1x pixel 8-direction kit into normalized
5-row RGBA sprite sheets + `mage_clips.json` + crisp 54x54 1:1 pixel bust `portrait.png`
under `public/sprites/mage/`.

Zero resampling or blur: every pixel is copied 1:1 via integer nearest-neighbor
blitting onto one shared square cell canvas (`144x144`, `anchorPx = [72, 136]`)
with exact horizontal foot-center alignment (zero shift on Left/Right `flipX: true` UV flips),
uniform bottom foot baseline, and >= 6px margin on every edge.

Row layouts (Row 0=S, Row 1=SE, Row 2=E, Row 3=NE, Row 4=N; SW/W/NW via `flipX: true`):
  - `idle.png`   (8 cols x 5 rows = 1152x720, 1440ms = 8x180ms organic breathing)
  - `walk.png`   (8 cols x 5 rows = 1152x720, 600ms  = 8x75ms composed upright walk)
  - `attack.png` (8 cols x 5 rows = 1152x720, 780ms, f3 charge 167ms, f4 release 133ms)
"""

from __future__ import annotations

import json
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ART_DIR = ROOT / "art" / "mage"
OUT_DIR = ROOT / "public" / "sprites" / "mage"

CELL_W = 144
CELL_H = 144
ANCHOR_X = 72
ANCHOR_Y = 136
MIN_EDGE_MARGIN = 6

LEGACY_FILES_TO_REMOVE = [
    "hurt.png",
    "hit.png",
    "death.png",
    "skill.png",
    ".DS_Store",
]

ROW_ORDER = ["S", "SE", "E", "NE", "N"]
DIRECTIONS_5ROW = {
    "S":  {"row": 0, "flipX": False},
    "SW": {"row": 1, "flipX": True},
    "W":  {"row": 2, "flipX": True},
    "NW": {"row": 3, "flipX": True},
    "N":  {"row": 4, "flipX": False},
    "NE": {"row": 3, "flipX": False},
    "E":  {"row": 2, "flipX": False},
    "SE": {"row": 1, "flipX": False},
}


def compute_boot_anchor(standing_128_path: Path) -> tuple[int, int]:
    """Compute exact (foot_center_x, foot_bottom_y_exclusive) from a grounded 128x128 standing frame."""
    im = Image.open(standing_128_path).convert("RGBA")
    a = np.array(im)
    op = a[:, :, 3] >= 128
    ys, xs = np.where(op)
    foot_y_max = int(ys.max())
    # Measure central boot span in the bottom 16px (excluding slender staff butt outside torso x=44..86)
    bot_mask = op[foot_y_max - 15 : foot_y_max + 1, 44:86]
    _, bxs = np.where(bot_mask)
    if len(bxs):
        cx = int(round(44 + 0.5 * (bxs.min() + bxs.max())))
    else:
        cx = int(round(0.5 * (xs.min() + xs.max())))
    return (cx, foot_y_max + 1)


def blit_centered(
    frame: Image.Image,
    src_anchor: tuple[int, int],
    label: str,
) -> tuple[Image.Image, tuple[int, int, int, int]]:
    """Blit 1x RGBA pixel frame onto CELL_W x CELL_H aligning src_anchor -> (ANCHOR_X, ANCHOR_Y)."""
    rgba = frame.convert("RGBA")
    bbox = rgba.getbbox()
    if bbox is None:
        raise ValueError(f"Transparent frame: {label}")

    dx = ANCHOR_X - src_anchor[0]
    dy = ANCHOR_Y - src_anchor[1]
    x0, y0, x1, y1 = bbox
    px0, py0, px1, py1 = x0 + dx, y0 + dy, x1 + dx, y1 + dy
    margins = (px0, py0, CELL_W - px1, CELL_H - py1)
    if min(margins) < MIN_EDGE_MARGIN:
        raise ValueError(
            f"Frame {label} violates >={MIN_EDGE_MARGIN}px margin on {CELL_W}x{CELL_H}: "
            f"placed=({px0},{py0},{px1},{py1}) margins(L,T,R,B)={margins}"
        )

    cell = Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
    cell.paste(rgba, (dx, dy))
    return cell, (px0, py0, px1, py1)


def pack_5row_clip(
    clip_name: str,
    src_root: Path,
    out_file: str,
    frame_count: int,
    anchors_by_dir: dict[str, tuple[int, int]],
    drawings: list[str],
    ticks: list[int],
    durations_ms: list[int],
    loop: bool,
    playback_rate: float,
    events: dict[str, int],
) -> tuple[Image.Image, dict, list[int]]:
    sheet = Image.new("RGBA", (CELL_W * frame_count, CELL_H * len(ROW_ORDER)), (0, 0, 0, 0))
    min_margins = [999, 999, 999, 999]
    row0_bboxes: list[tuple[int, int, int, int]] = []

    for r_idx, dir_lbl in enumerate(ROW_ORDER):
        dkey = dir_lbl.lower()
        src_anchor = anchors_by_dir[dir_lbl]
        for c_idx in range(frame_count):
            fp = src_root / dkey / f"f{c_idx}.png"
            if not fp.exists():
                raise FileNotFoundError(f"Missing frame: {fp}")
            cell, placed = blit_centered(Image.open(fp), src_anchor, f"{clip_name}[{dir_lbl}][{c_idx}]")
            if r_idx == 0:
                row0_bboxes.append(placed)
            m = (placed[0], placed[1], CELL_W - placed[2], CELL_H - placed[3])
            for k in range(4):
                min_margins[k] = min(min_margins[k], m[k])
            sheet.paste(cell, (c_idx * CELL_W, r_idx * CELL_H))

    out_path = OUT_DIR / out_file
    sheet.save(out_path, optimize=True)

    x0 = min(b[0] for b in row0_bboxes)
    y0 = min(b[1] for b in row0_bboxes)
    x1 = max(b[2] for b in row0_bboxes)
    y1 = max(b[3] for b in row0_bboxes)
    row0_bounds = [x0, y0, x1 - x0, y1 - y0]

    meta = {
        "file": out_file,
        "frames": frame_count,
        "rows": len(ROW_ORDER),
        "rowOrder": list(ROW_ORDER),
        "directions": DIRECTIONS_5ROW,
        "drawings": list(drawings),
        "ticks": list(ticks),
        "durationsMs": list(durations_ms),
        "loop": loop,
        "playbackRate": playback_rate,
        "events": dict(events),
    }
    print(
        f"Exported {out_path.relative_to(ROOT)}: {sheet.width}x{sheet.height} "
        f"({frame_count} cols x {len(ROW_ORDER)} rows, total={sum(durations_ms)}ms, "
        f"minMargins L/T/R/B={tuple(min_margins)})"
    )
    return sheet, meta, row0_bounds


def build_portrait(master_se_path: Path, out_path: Path) -> dict:
    """
    Build a crisp 54x54 1:1 native pixel-art bust portrait from locked SE mage.png (58x103),
    matching Archer and Warrior's 3/4 portrait angle and framing her wizard hat gem, silver bangs,
    sparkling violet-blue eyes, sapphire capelet clasps, and prismatic crystal staff tip.
    """
    master = Image.open(master_se_path).convert("RGBA")
    pw, ph = 54, 54
    portrait = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    # Crop 54x54 bust centered on head/face/crystal (y=6..60 of 58x103)
    portrait.alpha_composite(master, (27 - master.width // 2 - 2, -6))
    portrait.save(out_path, optimize=True)
    return {"file": out_path.name, "size": [pw, ph], "source": "art/mage/pixel-sprite/mage.png"}


def measure_staff_orb_anchors(idle_sheet: Image.Image, attack_sheet: Image.Image) -> dict:
    """
    Measure exact normalized crystal/burst anchor coordinates (offsetRight in [-0.5, 0.5],
    offsetUp in [0.0, 1.0] from cell bottom) across all 8 runtime directions for MAGE_STAFF_ORB_ANCHORS.
    """
    C_CCY = np.array([149, 197, 223], dtype=np.int16)  # #95c5df crystal cyan
    C_WHT = np.array([240, 232, 214], dtype=np.int16)  # #f0e8d6 crystal/burst white

    def find_orb_in_cell(cell: Image.Image, dir_lbl: str, is_burst: bool) -> tuple[float, float]:
        a = np.array(cell.convert("RGBA"))
        op = a[:, :, 3] >= 128
        rgb = a[:, :, :3].astype(np.int16)
        is_cyan = op & np.all(rgb == C_CCY, axis=2)
        # Restrict search away from eyes/hair for idle/non-burst; for burst (f3/f4/f5) use brightest cyan+white cluster!
        mask = is_cyan.copy()
        if is_burst:
            is_white = op & np.all(rgb == C_WHT, axis=2)
            # Include white pixels adjacent to cyan (the blazing arcane core!)
            from scipy import ndimage
            near_cyan = ndimage.binary_dilation(is_cyan, iterations=3)
            mask = is_cyan | (is_white & near_cyan)
        # Mask out face eyes band (central head y=60..72, x=56..88) only when NOT f4 S burst
        if not (is_burst and dir_lbl == "S"):
            if dir_lbl in ("S", "SE"):
                # In S/SE non-burst, staff crystal sits left of face (x < 64) except SE f4/f5 forward thrust (x > 74)
                if not is_burst:
                    mask[:, 62:] = False
            elif dir_lbl in ("E", "NE", "N"):
                # In E/NE/N, staff crystal sits right of center (x >= 72)
                mask[:, :72] = False
        # Exclude lower legs/cape
        mask[115:, :] = False
        ys, xs = np.where(mask)
        if len(xs) == 0:
            ys, xs = np.where(is_cyan)
        cx = float(xs.mean()) if len(xs) else ANCHOR_X
        cy = float(ys.mean()) if len(ys) else 72.0
        off_r = round((cx - CELL_W / 2.0) / CELL_W, 3)
        off_u = round((CELL_H - cy) / CELL_H, 3)
        return off_r, off_u

    anchors = {}
    for dname, cfg in DIRECTIONS_5ROW.items():
        row = int(cfg["row"])
        flip = bool(cfg["flipX"])
        base_dir = ROW_ORDER[row]

        idle_cell = idle_sheet.crop((0, row * CELL_H, CELL_W, (row + 1) * CELL_H))
        ir, iu = find_orb_in_cell(idle_cell, base_dir, False)
        if flip:
            ir = round(-ir, 3)

        atk_frames = []
        for col in range(8):
            acell = attack_sheet.crop((col * CELL_W, row * CELL_H, (col + 1) * CELL_W, (row + 1) * CELL_H))
            ar, au = find_orb_in_cell(acell, base_dir, is_burst=(col in (3, 4, 5)))
            if flip:
                ar = round(-ar, 3)
            atk_frames.append({"offsetRight": ar, "offsetUp": au})

        # Peak cast/release anchor = frame index 4 (f4 elemental release burst!)
        anchors[dname] = {
            "offsetRight": atk_frames[4]["offsetRight"],
            "offsetUp": atk_frames[4]["offsetUp"],
            "depthBias": 0.08 if dname == "N" else (0.10 if dname in ("NE", "NW") else 0.12),
            "attackFrames": atk_frames,
            "idle": {"offsetRight": ir, "offsetUp": iu},
        }
    return anchors


def build_qa_sheet(sheets: dict[str, Image.Image], qa_path: Path) -> None:
    pad = 16
    w = max(img.width for img in sheets.values()) + 88
    h = sum(img.height + 36 for img in sheets.values()) + pad * 2
    qa = Image.new("RGBA", (w, h), (34, 39, 48, 255))
    draw = ImageDraw.Draw(qa)

    cur_y = pad
    for name, sheet in sheets.items():
        cols = sheet.width // CELL_W
        rows = sheet.height // CELL_H
        draw.text(
            (16, cur_y),
            f"{name}.png - {sheet.width}x{sheet.height} ({cols} cols x {rows} rows [{','.join(ROW_ORDER)}] of {CELL_W}x{CELL_H}, anchor=[{ANCHOR_X},{ANCHOR_Y}])",
            fill=(150, 235, 255, 255),
        )
        cur_y += 22
        qa.alpha_composite(sheet, (64, cur_y))
        for r_idx, dir_lbl in enumerate(ROW_ORDER):
            ry = cur_y + r_idx * CELL_H
            draw.text((16, ry + CELL_H // 2 - 8), f"R{r_idx}:{dir_lbl}", fill=(140, 235, 180, 255))
            draw.line([(64, ry + ANCHOR_Y - 1), (64 + sheet.width, ry + ANCHOR_Y - 1)], fill=(255, 224, 92, 200), width=1)
            draw.line([(64, ry + ANCHOR_Y - 71), (64 + sheet.width, ry + ANCHOR_Y - 71)], fill=(90, 224, 255, 120), width=1)
        for c_idx in range(cols):
            cx = 64 + c_idx * CELL_W + ANCHOR_X
            draw.line([(cx, cur_y), (cx, cur_y + sheet.height)], fill=(255, 205, 95, 65), width=1)
        cur_y += sheet.height + 14

    qa_path.parent.mkdir(parents=True, exist_ok=True)
    qa.save(qa_path)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    for legacy_name in LEGACY_FILES_TO_REMOVE:
        lp = OUT_DIR / legacy_name
        if lp.exists():
            lp.unlink()
            print(f"Removed legacy file: {lp.relative_to(ROOT)}")

    anchors_by_dir = {
        dir_lbl: compute_boot_anchor(ART_DIR / "views" / f"view-{dir_lbl.lower()}" / f"mage_{dir_lbl.lower()}_128.png")
        for dir_lbl in ROW_ORDER
    }
    print("Measured boot anchors (128x128):", anchors_by_dir)

    # 1. `idle.png` (8 cols x 5 rows, 1440ms = 8x180ms organic breathing)
    idle_sheet, idle_meta, idle_content_bounds = pack_5row_clip(
        clip_name="idle",
        src_root=ART_DIR / "anim" / "idle_breath",
        out_file="idle.png",
        frame_count=8,
        anchors_by_dir=anchors_by_dir,
        drawings=[f"idle_{i}" for i in range(8)],
        ticks=[11] * 8,
        durations_ms=[180] * 8,
        loop=True,
        playback_rate=1.0,
        events={},
    )

    # 2. `walk.png` (8 cols x 5 rows, 600ms = 8x75ms composed upright walk)
    walk_sheet, walk_meta, _ = pack_5row_clip(
        clip_name="walk",
        src_root=ART_DIR / "anim" / "mage_walk",
        out_file="walk.png",
        frame_count=8,
        anchors_by_dir=anchors_by_dir,
        drawings=[f"walk_{i}" for i in range(8)],
        ticks=[4, 5, 4, 5, 4, 5, 4, 5],
        durations_ms=[75] * 8,
        loop=True,
        playback_rate=1.0,
        events={"step_r": 1, "step_l": 5},
    )

    # 3. `attack.png` (8 cols x 5 rows, 780ms, f3=167ms charge hold, f4=133ms release/hit burst)
    attack_sheet, attack_meta, _ = pack_5row_clip(
        clip_name="attack",
        src_root=ART_DIR / "anim" / "arcane_cast",
        out_file="attack.png",
        frame_count=8,
        anchors_by_dir=anchors_by_dir,
        drawings=["start", "lift", "gather", "charge", "release", "recoil", "settle", "recover"],
        ticks=[4, 4, 5, 10, 8, 6, 5, 5],
        durations_ms=[65, 75, 85, 167, 133, 95, 85, 75],
        loop=False,
        playback_rate=1.30,
        events={"hit": 4, "release": 4},
    )
    skill_meta = {**attack_meta, "playbackRate": 1.0}

    portrait_path = OUT_DIR / "portrait.png"
    portrait_meta = build_portrait(ART_DIR / "pixel-sprite" / "mage.png", portrait_path)
    print(f"Exported {portrait_path.relative_to(ROOT)}: {portrait_meta['size'][0]}x{portrait_meta['size'][1]}")

    manifest = {
        "schema": "aetheria.flip_strip_kit.v2",
        "character": "mage",
        "title": "Prismatic Aether-Mage",
        "cellSize": [CELL_W, CELL_H],
        "anchorPx": [ANCHOR_X, ANCHOR_Y],
        "bodyHeightPx": 86,
        "totalHeightPx": 103,
        "idleContentBounds": idle_content_bounds,
        "defaultFacing": "right",
        "tickRateHz": 60,
        "portrait": portrait_meta["file"],
        "clips": {
            "idle": idle_meta,
            "walk": walk_meta,
            "attack": attack_meta,
            "skill": skill_meta,
        },
    }
    manifest_path = OUT_DIR / "mage_clips.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Exported {manifest_path.relative_to(ROOT)} (idleContentBounds={idle_content_bounds})")

    orb_anchors = measure_staff_orb_anchors(idle_sheet, attack_sheet)
    (ART_DIR / "packed_orb_anchors.json").write_text(json.dumps(orb_anchors, indent=2) + "\n", encoding="utf-8")
    print("Measured MAGE_STAFF_ORB_ANCHORS (f4 release + idle):")
    for d in ["S", "SW", "W", "NW", "N", "NE", "E", "SE"]:
        a = orb_anchors[d]
        print(f"  {d:2s}: release=({a['offsetRight']:+.3f}, {a['offsetUp']:.3f})  idle=({a['idle']['offsetRight']:+.3f}, {a['idle']['offsetUp']:.3f})")

    qa_out = Path(os.environ.get("MAGE_QA_OUT") or str(ART_DIR / "packed_qa_sheet_8dir.png"))
    build_qa_sheet({"idle": idle_sheet, "walk": walk_sheet, "attack": attack_sheet}, qa_out)
    print(f"Saved QA verification sheet: {qa_out}")


if __name__ == "__main__":
    main()
