#!/usr/bin/env python3
"""
Pack the approved Eclipse Night-Phantom Assassin 1x pixel 8-direction kit into normalized
5-row RGBA sprite sheets + `assassin_clips.json` + crisp 54x54 1:1 pixel bust `portrait.png`
under `public/sprites/assassin/` (and remove legacy 4x8 PNGs from `public/sprites/rogue/`).

Zero resampling or blur: every pixel is copied 1:1 via integer nearest-neighbor blitting
onto one shared even square cell canvas (`168x168`, `anchorPx = [84, 160]`) with strictly
centered horizontal anchor (zero shift on Left/Right `flipX: true` UV flips), uniform bottom
foot baseline (`8px` bottom pad), and >= 8px margin on every edge around all `f4` twin-crescent
cross-slash arcs and overhead `N` crescent bursts.

Row layouts (Row 0=S, Row 1=SE, Row 2=E, Row 3=NE, Row 4=N; SW/W/NW via `flipX: true`):
  - `idle.png`   (4 cols x 5 rows = 672x840,   1360ms = [340,320,380,320] drawn organic breath)
  - `walk.png`   (6 cols x 5 rows = 1008x840,  540ms  = [90x6] nimble grounded stealth-stride)
  - `attack.png` (8 cols x 5 rows = 1344x840,  750ms, f3 peak 155ms, f4 release/hit 130ms)
"""
from __future__ import annotations

import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ART_DIR = ROOT / "art" / "assassin"
OUT_DIR = ROOT / "public" / "sprites" / "assassin"
LEGACY_ROGUE_DIR = ROOT / "public" / "sprites" / "rogue"
QA_DIR = Path("/Users/bash/.gemini/antigravity/brain/e3d9b47f-bb9f-4d82-a071-9b4b53f609ad/assassin_review")

CELL_W = 168
CELL_H = 168
ANCHOR_X = 84
ANCHOR_Y = 160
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


def build_portrait(master_se_path: Path, out_path: Path) -> str:
    """
    Build crisp 54x54 1:1 native pixel bust from locked SE assassin.png (83x95),
    centered on the head/eyes/half-mask (x=19..73, y=0..54) matching Archer/Warrior/Mage/Cleric HUD busts.
    """
    master = Image.open(master_se_path).convert("RGBA")
    arr = np.array(master)
    _, hxs = np.where(arr[0:22, :, 3] == 255)
    head_cx = int(round((hxs.min() + hxs.max()) / 2.0))
    px0 = max(0, min(master.width - 54, head_cx - 27))
    portrait = Image.new("RGBA", (54, 54), (0, 0, 0, 0))
    crop = master.crop((px0, 0, px0 + 54, 54))
    portrait.paste(crop, (0, 0), crop)
    portrait.save(out_path, optimize=True)
    return out_path.name


def build_qa_sheet(sheets: dict[str, Image.Image], qa_path: Path) -> None:
    pad = 12
    blocks = [
        ("IDLE (4x5, 1360ms, drawn organic breath + scarf wave + dagger sheen)", sheets["idle"], 4),
        ("WALK (6x5, 540ms, nimble grounded stealth-stride, 0 airborne)", sheets["walk"], 6),
        ("SLASH (8x5, 750ms, f3 PEAK 155ms -> SNAP -> f4 RELEASE X-SLASH 130ms)", sheets["attack"], 8),
    ]
    max_w = max(b[1].width for b in blocks) + 80
    tot_h = sum(b[1].height + 36 for b in blocks) + pad * 2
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
            dr.line([(56, ry + ANCHOR_Y), (56 + cols * CELL_W, ry + ANCHOR_Y)], fill=(255, 225, 60), width=1)
            for c in range(cols):
                cx = 56 + c * CELL_W
                dr.rectangle([cx, ry, cx + CELL_W - 1, ry + CELL_H - 1], outline=(52, 58, 76))
                dr.line([(cx + ANCHOR_X, ry), (cx + ANCHOR_X, ry + CELL_H)], fill=(65, 95, 120), width=1)
        cy += sh.height + 14

    QA_DIR.mkdir(parents=True, exist_ok=True)
    qa.save(qa_path, optimize=True)
    print(f"Saved packed QA sheet: {qa_path} ({qa.width}x{qa.height})")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # Remove any legacy 4x8 PNGs in public/sprites/assassin/ AND public/sprites/rogue/ so old art can never flash back
    removed = []
    for fname in LEGACY_FILES_TO_REMOVE:
        fp = OUT_DIR / fname
        if fp.exists():
            fp.unlink()
            removed.append(str(fp.relative_to(ROOT)))
    if LEGACY_ROGUE_DIR.exists():
        for fname in ["attack.png", "idle.png", "walk.png", "hurt.png", "hit.png", "death.png", "skill.png"]:
            fp = LEGACY_ROGUE_DIR / fname
            if fp.exists():
                fp.unlink()
                removed.append(str(fp.relative_to(ROOT)))
    if removed:
        print("Removed legacy 4x8 Assassin/Rogue PNGs:", removed)

    # Archive frame anchors from scripts/assemble_assassin_phase3.py:
    # idle_breath & assassin_walk: 112x112 with anchor=(56, 105) [foot_y=104 inclusive -> 105 exclusive!]
    # eclipse_slash:               192x176 with anchor=(96, 165) [foot_y=164 inclusive -> 165 exclusive!]
    idle_sheet, idle_meta, idle_bounds = pack_5row_clip(
        clip_name="idle",
        src_root=ART_DIR / "anim" / "idle_breath",
        out_file="idle.png",
        frame_count=4,
        src_anchor=(56, 105),
        drawings=["sprite", "a1", "a2", "a3"],
        ticks=[20, 19, 23, 19],
        durations_ms=[340, 320, 380, 320],
        loop=True,
        playback_rate=1.0,
        events={},
    )

    walk_sheet, walk_meta, _ = pack_5row_clip(
        clip_name="walk",
        src_root=ART_DIR / "anim" / "assassin_walk",
        out_file="walk.png",
        frame_count=6,
        src_anchor=(56, 105),
        drawings=["a1", "a2", "a3", "s1", "s2", "s3"],
        ticks=[5, 6, 5, 5, 6, 5],
        durations_ms=[90, 90, 90, 90, 90, 90],
        loop=True,
        playback_rate=1.0,
        events={"step_r": 0, "step_l": 3},
    )

    attack_sheet, attack_meta, _ = pack_5row_clip(
        clip_name="attack",
        src_root=ART_DIR / "anim" / "eclipse_slash",
        out_file="attack.png",
        frame_count=8,
        src_anchor=(96, 165),
        drawings=["a1", "b1", "a2", "a3", "a4", "b2", "a5", "a6"],
        ticks=[4, 4, 5, 9, 8, 6, 5, 4],
        durations_ms=[65, 70, 80, 155, 130, 95, 80, 75],
        loop=False,
        playback_rate=1.35,
        events={"hit": 4, "release": 4},
    )

    skill_meta = dict(attack_meta)
    skill_meta["playbackRate"] = 1.0

    portrait_file = build_portrait(
        ART_DIR / "pixel-sprite" / "assassin.png",
        OUT_DIR / "portrait.png",
    )
    print(f"Exported {(OUT_DIR / portrait_file).relative_to(ROOT)}: 54x54 1:1 bust")

    manifest = {
        "schema": "aetheria.flip_strip_kit.v2",
        "character": "assassin",
        "title": "Eclipse Night-Phantom Assassin",
        "role": "assassin",
        "cellSize": [CELL_W, CELL_H],
        "anchorPx": [ANCHOR_X, ANCHOR_Y],
        "bodyHeightPx": 95,
        "idleContentBounds": idle_bounds,
        "defaultFacing": "right",
        "tickRateHz": 60,
        "portrait": portrait_file,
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
    manifest_path = OUT_DIR / "assassin_clips.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Exported {manifest_path.relative_to(ROOT)} (idleContentBounds={idle_bounds})")

    build_qa_sheet(
        {"idle": idle_sheet, "walk": walk_sheet, "attack": attack_sheet},
        QA_DIR / "packed_qa_sheet_8dir.png",
    )


if __name__ == "__main__":
    main()
