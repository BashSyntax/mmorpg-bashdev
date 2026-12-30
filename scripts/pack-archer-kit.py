#!/usr/bin/env python3
"""
Pack the approved Gale-Clockwork Falconer Archer 1x pixel 8-direction ASF kit into
normalized multi-row RGBA sprite sheets + v2 directional metadata JSON + matching
pixel portrait under `public/sprites/archer/`.

Zero resampling or blur: every pixel is copied 1:1 via integer nearest-neighbor
blitting onto one shared square cell canvas (`144x144`, `anchorPx = [72, 142]`)
locked to the exact same bottom-center foot baseline and horizontal flip pivot
across all 5 unique compass rows (`S, SE, E, NW, N`) and all clips (`idle`, `walk`,
`attack`/`skill`).
"""

from __future__ import annotations

import json
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ART_DIR = ROOT / "art" / "archer"
OUT_DIR = ROOT / "public" / "sprites" / "archer"

# Shared square cell dimensions:
# - 144x144 with anchorPx=[72, 142] guarantees exact horizontal center (72 = 144/2) for zero-shift
#   L/R UV flipping (`SW = flipX(SE)`, `W = flipX(E)`, `NE = flipX(NW)`), >= 12px headroom even on
#   the towering 12 o'clock North overhead arrow burst, and 2px clean bottom pad (zero edge bleed).
CELL_W = 144
CELL_H = 144
ANCHOR_X = 72
ANCHOR_Y = 142

# 5 unique directional rows (Row 0 = S so UI panels reading Row 0 show front-facing Archer)
ROW_ORDER = ["S", "SE", "E", "NW", "N"]

# Full 8-direction compass mapping (matching `Direction8` enum: 0=S .. 7=SE)
DIRECTIONS_8 = {
    "S":  {"row": 0, "flipX": False},
    "SW": {"row": 1, "flipX": True},
    "W":  {"row": 2, "flipX": True},
    "NW": {"row": 3, "flipX": False},
    "N":  {"row": 4, "flipX": False},
    "NE": {"row": 3, "flipX": True},
    "E":  {"row": 2, "flipX": False},
    "SE": {"row": 1, "flipX": False},
}

# Verified source folders and body-center/foot-baseline anchors per unique direction:
# - SE keeps exact starter-kit anchors verified pixel-identical to master archer.png.
# - S, E, NW, N align idle crown-center X to motion.json foot-baseline Y, and match walk/attack
#   head-crown/body X to motion.json ground baseline Y so idle<->walk<->attack transitions and
#   horizontal flips have 0px pop.
CLIP_SPECS = [
    {
        "clip": "idle",
        "out_file": "idle.png",
        "frame_count": 2,
        "drawings": ["idle_0", "idle_1"],
        "ticks": [37, 31],
        "durations_ms": [620, 520],
        "loop": True,
        "playback_rate": 1.0,
        "events": {},
        "rows": {
            "S":  {"src_dir": ART_DIR / "locomotion_8dir" / "idle_s" / "clean",  "src_anchor": (36, 95)},
            "SE": {"src_dir": ART_DIR / "idle_breath" / "clean",                 "src_anchor": (36, 97)},
            "E":  {"src_dir": ART_DIR / "locomotion_8dir" / "idle_e" / "clean",  "src_anchor": (27, 97)},
            "NW": {"src_dir": ART_DIR / "locomotion_8dir" / "idle_nw" / "clean", "src_anchor": (40, 95)},
            "N":  {"src_dir": ART_DIR / "locomotion_8dir" / "idle_n" / "clean",  "src_anchor": (42, 95)},
        },
    },
    {
        "clip": "walk",
        "out_file": "walk.png",
        "frame_count": 6,
        "drawings": ["a1", "a2", "a3", "s1", "s2", "s3"],
        "ticks": [5, 3, 4, 5, 3, 4],
        "durations_ms": [83, 50, 67, 83, 50, 67],
        "loop": True,
        "playback_rate": 1.0,
        "events": {"step_r": 0, "step_l": 3},
        "rows": {
            "S":  {"src_dir": ART_DIR / "locomotion_8dir" / "walk_s" / "set-walk_s" / "clean",   "src_anchor": (39, 99)},
            "SE": {"src_dir": ART_DIR / "agile_run" / "set-agile_run" / "clean",                 "src_anchor": (39, 99)},
            "E":  {"src_dir": ART_DIR / "locomotion_8dir" / "walk_e" / "set-walk_e" / "clean",   "src_anchor": (43, 98)},
            "NW": {"src_dir": ART_DIR / "locomotion_8dir" / "walk_nw" / "set-walk_nw" / "clean", "src_anchor": (39, 95)},
            "N":  {"src_dir": ART_DIR / "locomotion_8dir" / "walk_n" / "set-walk_n" / "clean",   "src_anchor": (42, 99)},
        },
    },
    {
        "clip": "attack",
        "out_file": "attack.png",
        "frame_count": 10,
        "drawings": ["sprite", "a1", "b1", "a2", "a3", "a4", "b2", "a5", "a6", "sprite"],
        "ticks": [5, 5, 3, 4, 10, 8, 4, 5, 5, 5],
        "durations_ms": [83, 84, 50, 66, 167, 133, 67, 83, 84, 83],
        "loop": False,
        "playback_rate": 1.35,
        "events": {"hit": 5, "release": 5},
        "rows": {
            "S":  {"src_dir": ART_DIR / "combat_8dir" / "shot_s" / "set-shot_s" / "clean",              "src_anchor": (42, 104)},
            "SE": {"src_dir": ART_DIR / "piercing_shot" / "set-piercing_gale_gear_shot-final" / "clean", "src_anchor": (44, 103)},
            "E":  {"src_dir": ART_DIR / "combat_8dir" / "shot_e" / "set-shot_e-v2" / "clean",           "src_anchor": (47, 105)},
            "NW": {"src_dir": ART_DIR / "combat_8dir" / "shot_nw" / "set-shot_nw" / "clean",            "src_anchor": (64, 108)},
            "N":  {"src_dir": ART_DIR / "combat_8dir" / "shot_n" / "set-shot_n" / "clean",              "src_anchor": (58, 131)},
        },
    },
]

# Legacy 4x8 green-hooded sheets to keep absent so they can never flash back on screen
LEGACY_FILES_TO_REMOVE = [
    "hurt.png",
    "death.png",
    "skill.png",
]


def blit_centered(frame: Image.Image, src_anchor: tuple[int, int], label: str) -> Image.Image:
    """Blit 1x RGBA pixel frame onto CELL_W x CELL_H aligning src_anchor -> (ANCHOR_X, ANCHOR_Y)."""
    rgba = frame.convert("RGBA")
    bbox = rgba.getbbox()
    if bbox is None:
        raise ValueError(f"Encountered completely transparent frame: {label}")

    dx = ANCHOR_X - src_anchor[0]
    dy = ANCHOR_Y - src_anchor[1]

    x0, y0, x1, y1 = bbox
    px0, py0, px1, py1 = x0 + dx, y0 + dy, x1 + dx, y1 + dy
    if px0 < 0 or py0 < 0 or px1 > CELL_W or py1 > CELL_H:
        raise ValueError(
            f"Frame {label} clipped on {CELL_W}x{CELL_H} canvas: placed opaque bbox=({px0},{py0},{px1},{py1})"
        )

    cell = Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
    cell.paste(rgba, (dx, dy))
    return cell


def build_portrait(master_path: Path, out_path: Path) -> dict:
    """
    Build a crisp 54x54 1:1 native pixel-art bust/portrait from master archer.png (75x96),
    framing head, turquoise goggles, face, royal-blue cape shoulders, and clockwork falcon
    with zero resampling.
    """
    master = Image.open(master_path).convert("RGBA")
    pw, ph = 54, 54
    portrait = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    crop_x0 = 12
    crop_y0 = 0
    crop_box = (crop_x0, crop_y0, min(master.width, crop_x0 + pw), min(master.height, ph - 2))
    cropped = master.crop(crop_box)
    portrait.paste(cropped, (0, 2))
    portrait.save(out_path, optimize=True)
    return {"file": out_path.name, "size": [pw, ph], "source": "art/archer/pixel-sprite/archer.png"}


def build_qa_sheet(sheets: dict[str, Image.Image], qa_path: Path) -> None:
    """Render an alignment QA overview across all 3 multi-row packed sheets with baselines."""
    pad = 16
    w = max(img.width for img in sheets.values()) + 120
    h = sum(img.height + 36 for img in sheets.values()) + pad * 2
    qa = Image.new("RGBA", (w, h), (34, 39, 48, 255))
    draw = ImageDraw.Draw(qa)

    cur_y = pad
    for name, sheet in sheets.items():
        cols = sheet.width // CELL_W
        rows = sheet.height // CELL_H
        draw.text(
            (12, cur_y),
            f"{name}.png — {sheet.width}x{sheet.height} ({cols} cols x {rows} rows: {', '.join(ROW_ORDER)})",
            fill=(242, 224, 168, 255),
        )
        cur_y += 22
        qa.alpha_composite(sheet, (80, cur_y))
        for r_idx, dir_lbl in enumerate(ROW_ORDER):
            ry = cur_y + r_idx * CELL_H
            draw.text((16, ry + 58), f"r{r_idx}: {dir_lbl}", fill=(150, 240, 170, 255))
            draw.line([(80, ry + ANCHOR_Y - 1), (80 + sheet.width, ry + ANCHOR_Y - 1)], fill=(80, 230, 220, 190), width=1)
            for c_idx in range(cols):
                cx = 80 + c_idx * CELL_W + ANCHOR_X
                draw.line([(cx, ry), (cx, ry + CELL_H)], fill=(255, 205, 95, 70), width=1)
        cur_y += sheet.height + 14

    qa_path.parent.mkdir(parents=True, exist_ok=True)
    qa.save(qa_path)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    for legacy_name in LEGACY_FILES_TO_REMOVE:
        legacy_path = OUT_DIR / legacy_name
        if legacy_path.exists():
            legacy_path.unlink()
            print(f"Removed legacy sheet: {legacy_path.relative_to(ROOT)}")

    packed_sheets: dict[str, Image.Image] = {}
    clips_meta: dict[str, dict] = {}
    idle_content_bounds: list[int] | None = None

    n_rows = len(ROW_ORDER)
    for spec in CLIP_SPECS:
        n_frames = spec["frame_count"]
        sheet = Image.new("RGBA", (CELL_W * n_frames, CELL_H * n_rows), (0, 0, 0, 0))
        row0_bboxes: list[tuple[int, int, int, int]] = []

        for r_idx, dir_name in enumerate(ROW_ORDER):
            row_cfg = spec["rows"][dir_name]
            src_dir: Path = row_cfg["src_dir"]
            src_anchor: tuple[int, int] = row_cfg["src_anchor"]

            for c_idx in range(n_frames):
                frame_path = src_dir / f"frame_{c_idx:03d}.png"
                if not frame_path.exists():
                    raise FileNotFoundError(f"Missing frame: {frame_path}")
                frame_img = Image.open(frame_path)
                cell = blit_centered(frame_img, src_anchor, f"{spec['clip']}[{dir_name}][{c_idx}]")
                if r_idx == 0:
                    row0_bboxes.append(cell.getbbox())
                sheet.paste(cell, (c_idx * CELL_W, r_idx * CELL_H))

        out_path = OUT_DIR / spec["out_file"]
        sheet.save(out_path, optimize=True)
        packed_sheets[spec["clip"]] = sheet

        if spec["clip"] == "idle":
            x0 = min(b[0] for b in row0_bboxes)
            y0 = min(b[1] for b in row0_bboxes)
            x1 = max(b[2] for b in row0_bboxes)
            y1 = max(b[3] for b in row0_bboxes)
            idle_content_bounds = [x0, y0, x1 - x0, y1 - y0]

        clips_meta[spec["clip"]] = {
            "file": spec["out_file"],
            "frames": n_frames,
            "rows": n_rows,
            "rowOrder": list(ROW_ORDER),
            "directions": {k: dict(v) for k, v in DIRECTIONS_8.items()},
            "drawings": list(spec["drawings"]),
            "ticks": list(spec["ticks"]),
            "durationsMs": list(spec["durations_ms"]),
            "loop": spec["loop"],
            "playbackRate": spec["playback_rate"],
            "events": dict(spec["events"]),
        }
        print(
            f"Exported {out_path.relative_to(ROOT)}: {sheet.width}x{sheet.height} "
            f"({n_frames} cols x {n_rows} rows of {CELL_W}x{CELL_H}, total={sum(spec['durations_ms'])}ms)"
        )

    # `skill` shares `attack.png` at native 1.0x speed (preserving a3:10 peak hold and a4:8 burst)
    attack_clip = clips_meta["attack"]
    clips_meta["skill"] = {
        "file": attack_clip["file"],
        "frames": attack_clip["frames"],
        "rows": attack_clip["rows"],
        "rowOrder": list(attack_clip["rowOrder"]),
        "directions": {k: dict(v) for k, v in attack_clip["directions"].items()},
        "drawings": list(attack_clip["drawings"]),
        "ticks": list(attack_clip["ticks"]),
        "durationsMs": list(attack_clip["durationsMs"]),
        "loop": False,
        "playbackRate": 1.0,
        "events": dict(attack_clip["events"]),
    }

    # Build matching pixel portrait
    portrait_path = OUT_DIR / "portrait.png"
    portrait_meta = build_portrait(ART_DIR / "pixel-sprite" / "archer.png", portrait_path)
    print(f"Exported {portrait_path.relative_to(ROOT)}: {portrait_meta['size'][0]}x{portrait_meta['size'][1]}")

    # Write archer_clips.json (v2 directional multi-row clip kit)
    manifest = {
        "schema": "aetheria.directional_clip_kit.v2",
        "character": "archer",
        "title": "Gale-Clockwork Falconer",
        "cellSize": [CELL_W, CELL_H],
        "anchorPx": [ANCHOR_X, ANCHOR_Y],
        "bodyHeightPx": 95,
        "idleContentBounds": idle_content_bounds,
        "defaultFacing": "right",
        "tickRateHz": 60,
        "portrait": portrait_meta["file"],
        "clips": clips_meta,
    }
    manifest_path = OUT_DIR / "archer_clips.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"Exported {manifest_path.relative_to(ROOT)} (idleContentBounds={idle_content_bounds})")

    qa_out = os.environ.get("ARCHER_QA_OUT")
    if qa_out:
        build_qa_sheet(packed_sheets, Path(qa_out))
        print(f"Saved QA verification sheet: {qa_out}")


if __name__ == "__main__":
    main()
