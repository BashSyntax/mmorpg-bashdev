#!/usr/bin/env python3
"""
Pack the approved Cleric (Support class slot) 1x pixel 8-direction kit into normalized
5-row RGBA sprite sheets + `cleric_clips.json` + crisp 54x54 1:1 pixel bust `portrait.png`
under `public/sprites/cleric/`.

Zero resampling or blur: every pixel is copied 1:1 via integer nearest-neighbor blitting
onto one shared even square cell canvas (`200x200`, `anchorPx = [100, 192]`) with strictly
centered horizontal anchor (zero shift on Left/Right `flipX: true` UV flips), uniform bottom
foot baseline (`8px` bottom pad), and >= 6px margin on every edge around the wide `f4`
radiant golden cross-star bursts and rising holy runes.

Row layouts (Row 0=S, Row 1=SE, Row 2=E, Row 3=NE, Row 4=N; SW/W/NW via `flipX: true`):
  - `idle.png`   (4 cols x 5 rows = 800x1000,  1440ms = [360,340,400,340] drawn organic breath)
  - `walk.png`   (6 cols x 5 rows = 1200x1000, 600ms  = [105,95,100,105,95,100] upright walk)
  - `attack.png` (8 cols x 5 rows = 1600x1000, 780ms, f3 charge 167ms, f4 release/hit 133ms)
"""

from __future__ import annotations

import json
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ART_DIR = ROOT / "art" / "cleric"
OUT_DIR = ROOT / "public" / "sprites" / "cleric"
QA_DIR = Path("/Users/bash/.gemini/antigravity/brain/e3d9b47f-bb9f-4d82-a071-9b4b53f609ad/cleric_review")

CELL_W = 200
CELL_H = 200
ANCHOR_X = 100
ANCHOR_Y = 192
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
    src_anchor: tuple[int, int],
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
    Build crisp 54x54 1:1 native pixel bust from locked SE cleric.png (68x96),
    matching Archer/Warrior/Mage portrait angle and framing hood, golden diadem,
    warm golden-violet eyes, smile, collar, and upper open spellbook corner.
    """
    master = Image.open(master_se_path).convert("RGBA")
    pw, ph = 54, 54
    portrait = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    crop = master.crop((9, 0, 63, 54))
    portrait.paste(crop, (0, 0), crop)
    portrait.save(out_path, optimize=True)
    return {"file": out_path.name, "size": [pw, ph], "source": "art/cleric/pixel-sprite/cleric.png"}


def measure_book_cast_anchors(attack_sheet: Image.Image) -> dict:
    """
    Measure exact normalized holy cross-star / open-spellbook burst center coordinates
    (offsetRight in [-0.5, 0.5], offsetUp in [0.0, 1.0] from cell bottom) across all 8 runtime
    directions on f4 (release burst) and f0..f7 for CLERIC_BOOK_CAST_ANCHORS.
    """
    C_CORE = np.array([255, 252, 224], dtype=np.int16)  # #fffce0 white-gold core
    C_GOLD = np.array([255, 236, 130], dtype=np.int16)  # #ffec82 sunlit gold burst

    def find_burst_in_cell(cell: Image.Image, base_dir: str, col: int) -> tuple[float, float]:
        a = np.array(cell.convert("RGBA"))
        op = a[:, :, 3] >= 128
        rgb = a[:, :, :3].astype(np.int16)
        is_core = op & (np.all(rgb == C_CORE, axis=2) | np.all(rgb == C_GOLD, axis=2))
        ys, xs = np.where(is_core)
        if len(xs) >= 6:
            cx = float(np.median(xs))
            cy = float(np.median(ys))
        else:
            # Sensible directional spellbook position fallback for calm frames f0/f7
            defaults = {
                "S":  (100.0, 142.0),
                "SE": (118.0, 144.0),
                "E":  (124.0, 144.0),
                "NE": (116.0, 140.0),
                "N":  (100.0, 108.0),
            }
            cx, cy = defaults[base_dir]
        off_r = round((cx - CELL_W / 2.0) / CELL_W, 3)
        off_u = round((CELL_H - cy) / CELL_H, 3)
        return off_r, off_u

    anchors = {}
    for dname, cfg in DIRECTIONS_5ROW.items():
        row = int(cfg["row"])
        flip = bool(cfg["flipX"])
        base_dir = ROW_ORDER[row]
        frames_list = []
        for col in range(8):
            cell = attack_sheet.crop((col * CELL_W, row * CELL_H, (col + 1) * CELL_W, (row + 1) * CELL_H))
            ar, au = find_burst_in_cell(cell, base_dir, col)
            if flip:
                ar = round(-ar, 3)
            frames_list.append({"offsetRight": ar, "offsetUp": au})
        anchors[dname] = {
            "offsetRight": frames_list[4]["offsetRight"],
            "offsetUp": frames_list[4]["offsetUp"],
            "depthBias": 0.08 if dname == "N" else (0.10 if dname in ("NE", "NW") else 0.14),
            "attackFrames": frames_list,
        }
    return anchors


def build_qa_sheet(sheets: dict[str, Image.Image], qa_path: Path) -> None:
    """Render compact 5-row alignment QA overview verifying centered anchorPx=[100,192] & uniform ground line."""
    scale = 1
    pad = 12
    # Show idle (4f), walk (6f), and cast (8f) stacked vertically with anchor crosshairs
    blocks = [
        ("IDLE (4x5, 1440ms)", sheets["idle"], 4),
        ("WALK (6x5, 600ms, upright)", sheets["walk"], 6),
        ("CAST (8x5, 780ms, f3 PEAK / f4 RELEASE)", sheets["attack"], 8),
    ]
    max_w = max(b[1].width for b in blocks) * scale + 80
    tot_h = sum(b[1].height * scale + 36 for b in blocks) + pad * 2
    qa = Image.new("RGB", (max_w, tot_h), (20, 22, 30))
    dr = ImageDraw.Draw(qa)

    cy = pad
    for title, sh, cols in blocks:
        dr.text((12, cy), title, fill=(255, 232, 160))
        cy += 22
        qa.paste(sh, (56, cy), sh)
        for r in range(5):
            ry = cy + r * CELL_H
            dr.text((12, ry + CELL_H // 2 - 6), ROW_ORDER[r], fill=(190, 220, 250))
            # Ground baseline y = ANCHOR_Y
            dr.line([(56, ry + ANCHOR_Y), (56 + cols * CELL_W, ry + ANCHOR_Y)], fill=(255, 225, 60), width=1)
            for c in range(cols):
                cx = 56 + c * CELL_W
                dr.rectangle([cx, ry, cx + CELL_W - 1, ry + CELL_H - 1], outline=(52, 58, 76))
                dr.line([(cx + ANCHOR_X, ry), (cx + ANCHOR_X, ry + CELL_H)], fill=(65, 95, 120), width=1)
        cy += sh.height + 14

    QA_DIR.mkdir(parents=True, exist_ok=True)
    # Save scaled-down 50% readable preview so it's fast to load while staying razor crisp
    qa.save(qa_path, optimize=True)
    print(f"Saved packed QA sheet: {qa_path} ({qa.width}x{qa.height})")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    removed = []
    for fname in LEGACY_FILES_TO_REMOVE:
        fp = OUT_DIR / fname
        if fp.exists():
            fp.unlink()
            removed.append(fname)
    if removed:
        print("Removed legacy Cleric files:", removed)

    # Archive frame anchors from scripts/assemble_cleric_phase3.py:
    # idle_breath & cleric_walk: 112x112 with anchor=(56, 105) [foot_y=104 inclusive -> 105 exclusive!]
    # radiant_cast:              208x160 with anchor=(104, 151) [foot_y=150 inclusive -> 151 exclusive!]
    idle_sheet, idle_meta, idle_bounds = pack_5row_clip(
        clip_name="idle",
        src_root=ART_DIR / "anim" / "idle_breath",
        out_file="idle.png",
        frame_count=4,
        src_anchor=(56, 105),
        drawings=["sprite", "a1", "a2", "a3"],
        ticks=[22, 20, 24, 20],
        durations_ms=[360, 340, 400, 340],
        loop=True,
        playback_rate=1.0,
        events={},
    )

    walk_sheet, walk_meta, _ = pack_5row_clip(
        clip_name="walk",
        src_root=ART_DIR / "anim" / "cleric_walk",
        out_file="walk.png",
        frame_count=6,
        src_anchor=(56, 105),
        drawings=["a1", "a2", "a3", "s1", "s2", "s3"],
        ticks=[6, 6, 6, 6, 6, 6],
        durations_ms=[105, 95, 100, 105, 95, 100],
        loop=True,
        playback_rate=1.0,
        events={"step_r": 0, "step_l": 3},
    )

    attack_sheet, attack_meta, _ = pack_5row_clip(
        clip_name="attack",
        src_root=ART_DIR / "anim" / "radiant_cast",
        out_file="attack.png",
        frame_count=8,
        src_anchor=(104, 151),
        drawings=["a1", "b1", "a2", "a3", "a4", "b2", "a5", "a6"],
        ticks=[4, 4, 5, 10, 8, 6, 5, 5],
        durations_ms=[65, 75, 85, 167, 133, 95, 85, 75],
        loop=False,
        playback_rate=1.30,
        events={"hit": 4, "release": 4},
    )

    skill_meta = dict(attack_meta)
    skill_meta["playbackRate"] = 1.0

    portrait_meta = build_portrait(
        ART_DIR / "pixel-sprite" / "cleric.png",
        OUT_DIR / "portrait.png",
    )
    print(f"Exported {(OUT_DIR / 'portrait.png').relative_to(ROOT)}: 54x54 1:1 bust")

    manifest = {
        "schema": "aetheria.flip_strip_kit.v2",
        "character": "cleric",
        "title": "Radiant Grimoire Cleric",
        "role": "support",
        "cellSize": [CELL_W, CELL_H],
        "anchorPx": [ANCHOR_X, ANCHOR_Y],
        "bodyHeightPx": 96,
        "idleContentBounds": idle_bounds,
        "defaultFacing": "right",
        "tickRateHz": 60,
        "portrait": portrait_meta["file"],
        "clips": {
            "idle": idle_meta,
            "walk": walk_meta,
            "attack": attack_meta,
            "skill": skill_meta,
        },
        "fallbacks": {
            "hurt": {"clip": "idle", "frame": 0, "mode": "flash_tilt", "useCurrentDirection": True},
            "death": {"clip": "idle", "frame": 0, "mode": "tilt_fade", "useCurrentDirection": True},
        },
    }
    manifest_path = OUT_DIR / "cleric_clips.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Exported {manifest_path.relative_to(ROOT)} (idleContentBounds={idle_bounds})")

    anchors = measure_book_cast_anchors(attack_sheet)
    anchors_path = ART_DIR / "packed_book_anchors.json"
    anchors_path.write_text(json.dumps(anchors, indent=2) + "\n", encoding="utf-8")
    print(f"Saved {anchors_path.relative_to(ROOT)}:")
    for d in ["S", "SW", "W", "NW", "N", "NE", "E", "SE"]:
        a = anchors[d]
        print(f"  {d:2s}: f4=({a['offsetRight']:+.3f}, {a['offsetUp']:.3f}) depthBias={a['depthBias']}")

    build_qa_sheet(
        {"idle": idle_sheet, "walk": walk_sheet, "attack": attack_sheet},
        QA_DIR / "packed_qa_sheet_8dir.png",
    )


if __name__ == "__main__":
    main()
