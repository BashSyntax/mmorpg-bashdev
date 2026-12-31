#!/usr/bin/env python3
"""
Pack the approved Sunforge Aether-Vanguard Warrior 1x pixel ASF 8-direction kit into
normalized multi-row RGBA sprite sheets + `warrior_clips.json` + crisp 54x54 1:1 pixel
bust `portrait.png` under `public/sprites/warrior/`.

Zero resampling or blur: every pixel is copied 1:1 via integer nearest-neighbor
blitting onto one shared square cell canvas (`168x168`, `anchorPx = [84, 162]`)
with exact horizontal center (zero shift on Left/Right `flipX: true` UV flips),
uniform bottom foot baseline, and >= 6px margin on every edge.

Row layouts:
  - `idle.png`   (2 cols x 5 rows): Row 0=S, Row 1=SE, Row 2=E, Row 3=NE, Row 4=N
                                    (SW/W/NW mapped via `flipX: true` of SE/E/NE)
  - `walk.png`   (6 cols x 5 rows): Row 0=S, Row 1=SE, Row 2=E, Row 3=NE, Row 4=N
                                    (SW/W/NW mapped via `flipX: true` of SE/E/NE)
  - `attack.png` (10 cols x 3 or 5 rows):
      - Full 5-row mode when `sunforge_cleave_ne` & `sunforge_cleave_n` final sets exist:
        Row 0=S, Row 1=SE, Row 2=E, Row 3=NE, Row 4=N
      - Interim 3-row mode (S, SE, E): Row 0=S, Row 1=SE, Row 2=E, mapping
        S->(0,false), SE->(1,false), SW->(1,true), E->(2,false), W->(2,true),
        NE->(2,false), NW->(2,true), N->(2,false) until NE & N cleave sheets finish.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ART_DIR = ROOT / "art" / "warrior"
OUT_DIR = ROOT / "public" / "sprites" / "warrior"

CELL_W = 168
CELL_H = 168
ANCHOR_X = 84
ANCHOR_Y = 162
MIN_EDGE_MARGIN = 6

# Legacy Warrior sheets that must be absent so old art can never flash back
LEGACY_FILES_TO_REMOVE = [
    "hurt.png",
    "hit.png",
    "death.png",
    "skill.png",
    ".DS_Store",
]


def resolve_attack_dir(base_dir: Path) -> Path | None:
    """Return the preferred final clean directory for an attack angle if present."""
    for sub in ("set-sunforge_cleave-locked", "set-sunforge_cleave-final"):
        cand = base_dir / sub / "clean"
        if cand.is_dir() and (cand / "frame_009.png").exists():
            return cand
    return None


def blit_centered(
    frame: Image.Image,
    src_anchor: tuple[int, int],
    label: str,
) -> tuple[Image.Image, tuple[int, int, int, int]]:
    """Blit 1x RGBA pixel frame onto CELL_W x CELL_H aligning src_anchor -> (ANCHOR_X, ANCHOR_Y)."""
    rgba = frame.convert("RGBA")
    bbox = rgba.getbbox()
    if bbox is None:
        raise ValueError(f"Encountered completely transparent frame: {label}")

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


def build_portrait(master_path: Path, out_path: Path) -> dict:
    """
    Build a crisp 54x54 1:1 native pixel-art bust/portrait from master warrior.png (66x98),
    framing tousled obsidian-black hair, forged bronze brow-circlet, fierce amber eyes,
    dark fur collar, oversized chained bastion pauldron, and greatsword guard with zero blur.
    """
    master = Image.open(master_path).convert("RGBA")
    pw, ph = 54, 54
    portrait = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    crop_w = min(master.width, pw)
    crop_h = min(master.height, ph - 2)
    cropped = master.crop((0, 0, crop_w, crop_h))
    portrait.paste(cropped, ((pw - crop_w) // 2, 2))
    portrait.save(out_path, optimize=True)
    return {"file": out_path.name, "size": [pw, ph], "source": "art/warrior/pixel-sprite/warrior.png"}


def build_qa_sheet(sheets: dict[str, tuple[Image.Image, list[str]]], qa_path: Path) -> None:
    """Render a multi-row alignment QA sheet across idle, walk, and attack with anchor & ground guides."""
    pad = 16
    w = max(img.width for img, _ in sheets.values()) + 88
    h = sum(img.height + 36 for img, _ in sheets.values()) + pad * 2
    qa = Image.new("RGBA", (w, h), (34, 39, 48, 255))
    draw = ImageDraw.Draw(qa)

    cur_y = pad
    for name, (sheet, row_order) in sheets.items():
        cols = sheet.width // CELL_W
        rows = sheet.height // CELL_H
        draw.text(
            (16, cur_y),
            f"{name}.png — {sheet.width}x{sheet.height} ({cols} cols x {rows} rows [{','.join(row_order)}] of {CELL_W}x{CELL_H}, anchor=[{ANCHOR_X},{ANCHOR_Y}])",
            fill=(245, 224, 155, 255),
        )
        cur_y += 22
        qa.alpha_composite(sheet, (64, cur_y))
        for r_idx, dir_lbl in enumerate(row_order):
            ry = cur_y + r_idx * CELL_H
            draw.text((16, ry + CELL_H // 2 - 8), f"R{r_idx}:{dir_lbl}", fill=(140, 235, 180, 255))
            draw.line(
                [(64, ry + ANCHOR_Y - 1), (64 + sheet.width, ry + ANCHOR_Y - 1)],
                fill=(80, 235, 225, 190),
                width=1,
            )
            draw.line(
                [(64, ry + ANCHOR_Y - 97), (64 + sheet.width, ry + ANCHOR_Y - 97)],
                fill=(235, 195, 80, 100),
                width=1,
            )
        for c_idx in range(cols):
            cx = 64 + c_idx * CELL_W + ANCHOR_X
            draw.line([(cx, cur_y), (cx, cur_y + sheet.height)], fill=(255, 205, 95, 70), width=1)
        cur_y += sheet.height + 14

    qa_path.parent.mkdir(parents=True, exist_ok=True)
    qa.save(qa_path)


def pack_multi_row_clip(
    clip_name: str,
    out_file: str,
    frame_count: int,
    drawings: list[str],
    ticks: list[int],
    durations_ms: list[int],
    loop: bool,
    playback_rate: float,
    events: dict[str, int],
    row_specs: list[tuple[str, Path, tuple[int, int]]],
    directions_map: dict[str, dict[str, int | bool]],
) -> tuple[Image.Image, list[str], dict, list[int] | None]:
    """Pack a multi-row directional clip strip and return (sheet, row_order, clip_meta, row0_bounds)."""
    n_rows = len(row_specs)
    sheet = Image.new("RGBA", (CELL_W * frame_count, CELL_H * n_rows), (0, 0, 0, 0))
    row_order: list[str] = []
    min_margins = [999, 999, 999, 999]
    row0_bboxes: list[tuple[int, int, int, int]] = []

    for r_idx, (dir_lbl, src_dir, src_anchor) in enumerate(row_specs):
        row_order.append(dir_lbl)
        for c_idx in range(frame_count):
            frame_path = src_dir / f"frame_{c_idx:03d}.png"
            if not frame_path.exists():
                raise FileNotFoundError(f"Missing frame for {clip_name}[{dir_lbl}]: {frame_path}")
            frame_img = Image.open(frame_path)
            cell, placed = blit_centered(frame_img, src_anchor, f"{clip_name}[{dir_lbl}][{c_idx}]")
            if r_idx == 0:
                row0_bboxes.append(placed)
            m = (placed[0], placed[1], CELL_W - placed[2], CELL_H - placed[3])
            for k in range(4):
                min_margins[k] = min(min_margins[k], m[k])
            sheet.paste(cell, (c_idx * CELL_W, r_idx * CELL_H))

    out_path = OUT_DIR / out_file
    sheet.save(out_path, optimize=True)

    row0_bounds: list[int] | None = None
    if row0_bboxes:
        x0 = min(b[0] for b in row0_bboxes)
        y0 = min(b[1] for b in row0_bboxes)
        x1 = max(b[2] for b in row0_bboxes)
        y1 = max(b[3] for b in row0_bboxes)
        row0_bounds = [x0, y0, x1 - x0, y1 - y0]

    meta = {
        "file": out_file,
        "frames": frame_count,
        "rows": n_rows,
        "rowOrder": row_order,
        "directions": directions_map,
        "drawings": list(drawings),
        "ticks": list(ticks),
        "durationsMs": list(durations_ms),
        "loop": loop,
        "playbackRate": playback_rate,
        "events": dict(events),
    }
    print(
        f"Exported {out_path.relative_to(ROOT)}: {sheet.width}x{sheet.height} "
        f"({frame_count} cols x {n_rows} rows [{','.join(row_order)}] of {CELL_W}x{CELL_H}, "
        f"total={sum(durations_ms)}ms, minMargins L/T/R/B={tuple(min_margins)})"
    )
    return sheet, row_order, meta, row0_bounds


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    for legacy_name in LEGACY_FILES_TO_REMOVE:
        legacy_path = OUT_DIR / legacy_name
        if legacy_path.exists():
            legacy_path.unlink()
            print(f"Removed legacy file: {legacy_path.relative_to(ROOT)}")

    full_5row_directions = {
        "S":  {"row": 0, "flipX": False},
        "SW": {"row": 1, "flipX": True},
        "W":  {"row": 2, "flipX": True},
        "NW": {"row": 3, "flipX": True},
        "N":  {"row": 4, "flipX": False},
        "NE": {"row": 3, "flipX": False},
        "E":  {"row": 2, "flipX": False},
        "SE": {"row": 1, "flipX": False},
    }

    # 1. `idle.png` (2 cols x 5 rows: S, SE, E, NE, N) — body-centered horizontally on ANCHOR_X=84
    idle_rows = [
        ("S",  ART_DIR / "idle_breath_s" / "clean",  (24, 98)),
        ("SE", ART_DIR / "idle_breath" / "clean",    (26, 99)),
        ("E",  ART_DIR / "idle_breath_e" / "clean",  (22, 98)),
        ("NE", ART_DIR / "idle_breath_ne" / "clean", (25, 97)),
        ("N",  ART_DIR / "idle_breath_n" / "clean",  (50, 96)),
    ]
    idle_sheet, idle_order, idle_meta, idle_content_bounds = pack_multi_row_clip(
        clip_name="idle",
        out_file="idle.png",
        frame_count=2,
        drawings=["idle_0", "idle_1"],
        ticks=[41, 34],
        durations_ms=[680, 560],
        loop=True,
        playback_rate=1.0,
        events={},
        row_specs=idle_rows,
        directions_map=full_5row_directions,
    )

    # 2. `walk.png` (6 cols x 5 rows: S, SE, E, NE, N) — unified 400ms cadence for seamless mid-run turns
    walk_rows = [
        ("S",  ART_DIR / "vanguard_run_s" / "set-vanguard_run-final" / "clean",  (27, 104)),
        ("SE", ART_DIR / "vanguard_run" / "set-vanguard_run-final" / "clean",    (32, 101)),
        ("E",  ART_DIR / "vanguard_run_e" / "set-vanguard_run-final" / "clean",  (31, 97)),
        ("NE", ART_DIR / "vanguard_run_ne" / "set-vanguard_run-final" / "clean", (30, 97)),
        ("N",  ART_DIR / "vanguard_run_n" / "set-vanguard_run-final" / "clean",  (49, 100)),
    ]
    walk_sheet, walk_order, walk_meta, _ = pack_multi_row_clip(
        clip_name="walk",
        out_file="walk.png",
        frame_count=6,
        drawings=["a1", "a2", "a3", "s1", "s2", "s3"],
        ticks=[5, 3, 4, 5, 3, 4],
        durations_ms=[83, 50, 67, 83, 50, 67],
        loop=True,
        playback_rate=1.0,
        events={"step_r": 0, "step_l": 3},
        row_specs=walk_rows,
        directions_map=full_5row_directions,
    )

    # 3. `attack.png` (10 cols x 3 or 5 rows) — auto-upgrades to 5 rows once NE & N cleave sets are built
    attack_s_dir  = resolve_attack_dir(ART_DIR / "sunforge_cleave_s")
    attack_se_dir = resolve_attack_dir(ART_DIR / "sunforge_cleave")
    attack_e_dir  = resolve_attack_dir(ART_DIR / "sunforge_cleave_e")
    attack_ne_dir = resolve_attack_dir(ART_DIR / "sunforge_cleave_ne")
    attack_n_dir  = resolve_attack_dir(ART_DIR / "sunforge_cleave_n")
    assert attack_s_dir and attack_se_dir and attack_e_dir

    if attack_ne_dir and attack_n_dir:
        attack_rows = [
            ("S",  attack_s_dir,  (58, 107)),
            ("SE", attack_se_dir, (62, 108)),
            ("E",  attack_e_dir,  (54, 104)),
            ("NE", attack_ne_dir, (54, 104)),
            ("N",  attack_n_dir,  (54, 104)),
        ]
        attack_directions = full_5row_directions
    else:
        attack_rows = [
            ("S",  attack_s_dir,  (58, 107)),
            ("SE", attack_se_dir, (62, 108)),
            ("E",  attack_e_dir,  (54, 104)),
        ]
        # Interim directional mapping: S/SE/SW/E/W use dedicated painted cleave rows;
        # NE/NW/N temporarily use the clean E/W profile cleave until NE & N cleave sheets finish.
        attack_directions = {
            "S":  {"row": 0, "flipX": False},
            "SW": {"row": 1, "flipX": True},
            "W":  {"row": 2, "flipX": True},
            "NW": {"row": 2, "flipX": True},
            "N":  {"row": 2, "flipX": False},
            "NE": {"row": 2, "flipX": False},
            "E":  {"row": 2, "flipX": False},
            "SE": {"row": 1, "flipX": False},
        }

    attack_sheet, attack_order, attack_meta, _ = pack_multi_row_clip(
        clip_name="attack",
        out_file="attack.png",
        frame_count=10,
        drawings=["sprite", "a1", "b1", "a2", "a3", "a4", "b2", "a5", "a6", "sprite"],
        ticks=[5, 5, 3, 4, 10, 8, 4, 5, 5, 5],
        durations_ms=[83, 84, 50, 66, 167, 133, 67, 83, 84, 83],
        loop=False,
        playback_rate=1.30,
        events={"hit": 5, "release": 5},
        row_specs=attack_rows,
        directions_map=attack_directions,
    )

    # `skill` shares `attack.png` at native 1.0x full-weight cleave speed (preserving a3:167ms hold & a4:133ms impact)
    skill_meta = {
        **attack_meta,
        "playbackRate": 1.0,
    }

    clips_meta = {
        "idle": idle_meta,
        "walk": walk_meta,
        "attack": attack_meta,
        "skill": skill_meta,
    }

    # Build crisp 54x54 1:1 native pixel bust portrait from locked master warrior.png
    portrait_path = OUT_DIR / "portrait.png"
    portrait_meta = build_portrait(ART_DIR / "pixel-sprite" / "warrior.png", portrait_path)
    print(f"Exported {portrait_path.relative_to(ROOT)}: {portrait_meta['size'][0]}x{portrait_meta['size'][1]}")

    manifest = {
        "schema": "aetheria.flip_strip_kit.v2",
        "character": "warrior",
        "title": "Sunforge Aether-Vanguard",
        "cellSize": [CELL_W, CELL_H],
        "anchorPx": [ANCHOR_X, ANCHOR_Y],
        "bodyHeightPx": 97,
        "idleContentBounds": idle_content_bounds,
        "defaultFacing": "right",
        "tickRateHz": 60,
        "portrait": portrait_meta["file"],
        "clips": clips_meta,
    }
    manifest_path = OUT_DIR / "warrior_clips.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Exported {manifest_path.relative_to(ROOT)} (idleContentBounds={idle_content_bounds})")

    qa_out = os.environ.get("WARRIOR_QA_OUT") or str(ART_DIR / "packed_qa_sheet_8dir.png")
    build_qa_sheet(
        {
            "idle": (idle_sheet, idle_order),
            "walk": (walk_sheet, walk_order),
            "attack": (attack_sheet, attack_order),
        },
        Path(qa_out),
    )
    print(f"Saved QA verification sheet: {qa_out}")


if __name__ == "__main__":
    main()
