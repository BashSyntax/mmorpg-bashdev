#!/usr/bin/env python3
"""
PixelLab API v2/v1 helper for rebuilding the Aetheria Sunforge Aether-Vanguard Warrior.
Reads PIXELLAB_API_KEY from .env (never prints or logs the key).
"""
from __future__ import annotations

import argparse
import base64
import json
import pathlib
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any

ROOT = pathlib.Path(__file__).resolve().parent.parent
ENV_PATH = ROOT / ".env"
ART_DIR = ROOT / "art" / "warrior"
ARCHER_SPRITE = ROOT / "art" / "archer" / "pixel-sprite" / "archer.png"
API_V2 = "https://api.pixellab.ai/v2"
API_V1 = "https://api.pixellab.ai/v1"

WARRIOR_DESC = (
    "32-bit HD-2D JRPG heroic-chibi male Sunforge vanguard warrior (Octopath Traveler proportions, "
    "about 3 heads tall, sturdier broader armored shoulders), facing right in 3/4 view, CAPELESS BACK (no cape). "
    "Open uncovered face with NO helmet, tousled obsidian-black hair with a forged bronze brow-circlet half-guard "
    "across his forehead, fierce determined amber eyes, dark shaggy fur-lined high armored collar around neck. "
    "Matte charcoal-obsidian forged steel lamellar armor with warm burnished bronze rivets and trim, "
    "one oversized asymmetrical chained bronze-and-obsidian bastion pauldron on his forward shoulder, "
    "glowing molten amber-gold aether furnace buckle at chest/belt, bold crimson-vermilion asymmetrical "
    "hip war-sash tabard drifting at his hip (NO back cape), dark lamellar gauntlets and sturdy armored boots. "
    "Holding a heavy broad dark obsidian-iron Sunforge greatsword with bright glowing molten orange-gold runic "
    "vent slots recessed along the blade spine and heavy brass-and-iron crossguard housing a bright amber core, "
    "held in a grounded two-handed diagonal guard angled up-right clear of face and knees. "
    "Crisp bold dark espresso-brown pixel outlines, 3-tone cel shading, clean silhouette separation."
)

WARRIOR_NEG = (
    "cape, cloak, mantle, billowing cape, red cape, blue cape, shiny silver knight armor, tin-can armor, "
    "closed helmet, bucket helmet, visor, helmet, hood, shield, blurry, anti-aliased, soft gradients, "
    "translucent glow halo, floor shadow, ground, text, watermark, grid, cropped, cut off sword"
)


def load_api_key() -> str:
    if not ENV_PATH.is_file():
        raise SystemExit("error: .env not found in workspace root")
    for line in ENV_PATH.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        if k.strip() == "PIXELLAB_API_KEY":
            val = v.strip()
            if val.startswith(('"', "'")):
                q = val[0]
                end = val.find(q, 1)
                val = val[1:end] if end != -1 else val[1:]
            else:
                if " #" in val:
                    val = val.split(" #", 1)[0]
                elif "#" in val:
                    val = val.split("#", 1)[0]
                val = val.strip()
            if val:
                return val
    raise SystemExit("error: PIXELLAB_API_KEY not found or empty in .env")


def api_request(
    url: str,
    *,
    method: str = "GET",
    api_key: str | None = None,
    payload: dict[str, Any] | None = None,
    timeout: int = 180,
) -> dict[str, Any]:
    headers = {
        "User-Agent": "Aetheria-Warrior-Pipeline/1.0",
        "Accept": "application/json",
    }
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {exc.code} on {method} {url}: {body[:800]}") from None


def encode_png_b64(path: pathlib.Path) -> dict[str, str]:
    raw = path.read_bytes()
    return {"type": "base64", "base64": base64.b64encode(raw).decode("ascii")}


def decode_b64_image(obj: Any) -> bytes:
    if isinstance(obj, dict):
        if "base64" in obj:
            raw = obj["base64"]
        elif "url" in obj:
            with urllib.request.urlopen(obj["url"], timeout=60) as r:
                return r.read()
        else:
            raise ValueError(f"Unexpected image object keys: {list(obj.keys())}")
    elif isinstance(obj, str):
        raw = obj
    else:
        raise ValueError(f"Unexpected image value type: {type(obj).__name__}")
    if "," in raw:
        raw = raw.split(",", 1)[1]
    return base64.b64decode(raw)


def cmd_check(_args: argparse.Namespace) -> None:
    key = load_api_key()
    bal = api_request(f"{API_V2}/balance", api_key=key, timeout=20)
    print("BALANCE_V2:", json.dumps(bal))


def cmd_prepare_ref(_args: argparse.Namespace) -> None:
    from PIL import Image

    ART_DIR.mkdir(parents=True, exist_ok=True)
    archer = Image.open(ARCHER_SPRITE).convert("RGBA")
    canvas = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    # Place Archer 1:1 centered horizontally, bottom aligned at y=114 (14px margin top/bottom)
    x = (128 - archer.width) // 2
    y = 114 - archer.height
    canvas.paste(archer, (x, y), archer)
    out = ART_DIR / "archer_style_ref_128.png"
    canvas.save(out)
    print(json.dumps({"status": "ok", "ref": str(out), "archer_size": [archer.width, archer.height], "placed_at": [x, y]}))


def _run_take(
    take_idx: int,
    endpoint: str,
    payload: dict[str, Any],
    out_dir: pathlib.Path,
    api_key: str,
) -> dict[str, Any]:
    take_dir = out_dir / f"take-{take_idx:02d}"
    take_dir.mkdir(parents=True, exist_ok=True)
    raw_path = take_dir / "generated.png"
    meta_path = take_dir / "meta.json"
    if raw_path.is_file() and meta_path.is_file():
        cached = json.loads(meta_path.read_text(encoding="utf-8"))
        cached["cached"] = True
        return cached
    t0 = time.time()
    resp = api_request(f"{API_V2}{endpoint}", method="POST", api_key=api_key, payload=payload, timeout=180)
    elapsed = round(time.time() - t0, 2)
    img_bytes = decode_b64_image(resp["image"])
    raw_path.write_bytes(img_bytes)

    meta = {
        "take": take_idx,
        "endpoint": endpoint,
        "elapsed_s": elapsed,
        "usage": resp.get("usage"),
        "seed": payload.get("seed"),
        "style_strength": payload.get("style_strength"),
        "coverage_percentage": payload.get("coverage_percentage"),
        "file": str(raw_path),
    }
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def cmd_stage1_takes(args: argparse.Namespace) -> None:
    key = load_api_key()
    out_dir = ART_DIR / args.out_name
    out_dir.mkdir(parents=True, exist_ok=True)
    ref_path = ART_DIR / "archer_style_ref_128.png"
    if not ref_path.is_file():
        raise SystemExit(f"error: missing {ref_path}; run prepare-ref first")
    style_b64 = encode_png_b64(ref_path)

    bal_before = api_request(f"{API_V2}/balance", api_key=key, timeout=20)
    print("BALANCE_BEFORE:", json.dumps(bal_before))

    # 3 diverse 128x128 native 1x pixel takes (cost: ~1 generation each = 3 total):
    # Take 1: Bitforge style-matched to Archer (style_strength=45, coverage=78%)
    # Take 2: Bitforge lighter style match for bolder Warrior palette (style_strength=28, coverage=78%)
    # Take 3: Pixflux sharp native 128x128 pixel art (no style override)
    jobs: list[tuple[int, str, dict[str, Any]]] = [
        (
            1,
            "/create-image-bitforge",
            {
                "description": WARRIOR_DESC,
                "negative_description": WARRIOR_NEG,
                "image_size": {"width": 128, "height": 128},
                "style_image": style_b64,
                "style_strength": 50,
                "text_guidance_scale": 8.0,
                "outline": "single color outline",
                "shading": "detailed shading",
                "detail": "highly detailed",
                "view": "low top-down",
                "direction": "south-east",
                "no_background": True,
                "coverage_percentage": 75,
                "seed": 10421,
            },
        ),
        (
            2,
            "/create-image-bitforge",
            {
                "description": WARRIOR_DESC,
                "negative_description": WARRIOR_NEG,
                "image_size": {"width": 128, "height": 128},
                "style_image": style_b64,
                "style_strength": 34,
                "text_guidance_scale": 8.5,
                "outline": "single color outline",
                "shading": "detailed shading",
                "detail": "highly detailed",
                "view": "low top-down",
                "direction": "south-east",
                "no_background": True,
                "coverage_percentage": 75,
                "seed": 20887,
            },
        ),
        (
            3,
            "/create-image-pixflux",
            {
                "description": WARRIOR_DESC,
                "image_size": {"width": 128, "height": 128},
                "text_guidance_scale": 8.5,
                "outline": "single color outline",
                "shading": "detailed shading",
                "detail": "highly detailed",
                "view": "low top-down",
                "direction": "south-east",
                "no_background": True,
                "background_removal_task": "remove_complex_background",
                "seed": 31337,
            },
        ),
    ]

    results: list[dict[str, Any]] = []
    # Free/trial PixelLab plan allows 1 concurrent job at a time: run sequentially and skip cached takes.
    for idx, ep, pl in jobs:
        res = _run_take(idx, ep, pl, out_dir, key)
        results.append(res)
        print("TAKE_DONE:", json.dumps(res), flush=True)
        if not res.get("cached"):
            time.sleep(1.5)

    results.sort(key=lambda r: r["take"])
    bal_after = api_request(f"{API_V2}/balance", api_key=key, timeout=20)
    print("BALANCE_AFTER:", json.dumps(bal_after))

    summary = {
        "route": "api:pixellab",
        "models": ["bitforge", "pixflux"],
        "balance_before": bal_before,
        "balance_after": bal_after,
        "takes": results,
    }
    (out_dir / "run.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")


def cmd_contact_sheet(args: argparse.Namespace) -> None:
    import numpy as np
    from PIL import Image, ImageDraw

    out_dir = ART_DIR / args.out_name
    archer = Image.open(ARCHER_SPRITE).convert("RGBA")
    archer_bbox = archer.getbbox()
    archer_crop = archer.crop(archer_bbox)

    takes_info: list[dict[str, Any]] = []
    for idx in (1, 2, 3):
        p = out_dir / f"take-{idx:02d}" / "generated.png"
        if not p.is_file():
            continue
        im = Image.open(p).convert("RGBA")
        # Also save a pure #FF00FF magenta preview copy for each take
        mag = Image.new("RGBA", im.size, (255, 0, 255, 255))
        mag.alpha_composite(im)
        mag_path = out_dir / f"take-{idx:02d}" / "magenta.png"
        mag.convert("RGB").save(mag_path)

        arr = np.array(im)
        opaque = arr[..., 3] > 16
        ys, xs = np.where(opaque)
        if len(xs):
            bbox = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
            bw, bh = bbox[2] - bbox[0], bbox[3] - bbox[1]
            # Count unique opaque RGB colors
            rgb = arr[opaque, :3]
            colors = len(np.unique(rgb.reshape(-1, 3), axis=0))
            touches = []
            if bbox[0] == 0: touches.append("left")
            if bbox[1] == 0: touches.append("top")
            if bbox[2] == im.width: touches.append("right")
            if bbox[3] == im.height: touches.append("bottom")
        else:
            bbox = (0, 0, 0, 0)
            bw = bh = colors = 0
            touches = ["empty"]

        meta_path = out_dir / f"take-{idx:02d}" / "meta.json"
        meta = json.loads(meta_path.read_text()) if meta_path.is_file() else {}
        takes_info.append({
            "take": idx,
            "path": str(p),
            "magenta_path": str(mag_path),
            "canvas": [im.width, im.height],
            "bbox": list(bbox),
            "opaque_size": [bw, bh],
            "unique_colors": colors,
            "touches_edge": touches,
            "endpoint": meta.get("endpoint"),
            "style_strength": meta.get("style_strength"),
            "usage": meta.get("usage"),
        })

    # Render crisp 4x nearest-neighbor contact sheet:
    # Row 1: #FF00FF magenta ground (Archer ref + Take 1 + Take 2 + Take 3, aligned on shared foot line!)
    # Row 2: Dark Aetheria slate (#242836) ground (same lineup!)
    # Row 3: 1x native scale lineup on dark slate so user also sees true game pixel scale
    scale = 4
    slot_w, slot_h = 136 * scale, 136 * scale
    pad = 24
    header_h = 64
    w = pad * 5 + slot_w * 4
    h = header_h + slot_h * 2 + 190 + pad * 4

    sheet = Image.new("RGB", (w, h), (26, 29, 38))
    draw = ImageDraw.Draw(sheet)
    draw.text(
        (pad, 16),
        "SUNFORGE AETHER-VANGUARD WARRIOR — STAGE 1 MASTER TAKES (4x Nearest-Neighbor, Shared Ground Line vs. Approved Archer 95px)",
        fill=(245, 224, 155),
    )

    items = [("ARCHER REF (95px)", archer_crop, None)]
    for info in takes_info:
        im = Image.open(info["path"]).convert("RGBA")
        crop = im.crop(tuple(info["bbox"])) if info["opaque_size"][0] > 0 else im
        ep = (info.get("endpoint") or "").replace("/create-image-", "")
        ss = f" ss={info['style_strength']}" if info.get("style_strength") is not None else ""
        lbl = f"TAKE {info['take']} ({ep}{ss}) {info['opaque_size'][0]}x{info['opaque_size'][1]}px {info['unique_colors']}c"
        items.append((lbl, crop, info))

    for row_idx, (bg_rgb, row_lbl) in enumerate([
        ((255, 0, 255), "KEY GROUND (#FF00FF)"),
        ((38, 43, 56), "GAME SLATE (#262B38)"),
    ]):
        ry = header_h + row_idx * (slot_h + pad + 26)
        draw.text((pad, ry - 20), row_lbl, fill=(170, 210, 240))
        foot_y = ry + slot_h - 14 * scale
        for col_idx, (lbl, crop, _info) in enumerate(items):
            rx = pad + col_idx * (slot_w + pad)
            draw.rectangle([rx, ry, rx + slot_w, ry + slot_h], fill=bg_rgb, outline=(90, 98, 120), width=2)
            # Guide lines: foot line, 95px Archer crown, 98px Warrior target crown
            draw.line([(rx, foot_y), (rx + slot_w, foot_y)], fill=(0, 255, 220), width=2)
            draw.line([(rx, foot_y - 95 * scale), (rx + slot_w, foot_y - 95 * scale)], fill=(255, 230, 90), width=1)
            draw.line([(rx, foot_y - 98 * scale), (rx + slot_w, foot_y - 98 * scale)], fill=(255, 130, 70), width=1)

            scaled = crop.resize((crop.width * scale, crop.height * scale), Image.Resampling.NEAREST)
            px = rx + (slot_w - scaled.width) // 2
            py = foot_y - scaled.height
            sheet.paste(scaled, (px, py), scaled)
            if row_idx == 0:
                draw.text((rx + 4, ry + 6), lbl, fill=(20, 10, 20))
            else:
                draw.text((rx + 4, ry + 6), lbl, fill=(240, 242, 248))

    # Row 3: 1x native size lineup on slate
    r3_y = header_h + 2 * (slot_h + pad + 26) + 10
    draw.text((pad, r3_y - 20), "1x NATIVE PIXEL SCALE LINEUP (Archer 95px | Take 1 | Take 2 | Take 3)", fill=(170, 210, 240))
    draw.rectangle([pad, r3_y, pad + 640, r3_y + 150], fill=(38, 43, 56), outline=(90, 98, 120), width=2)
    foot1x = r3_y + 132
    draw.line([(pad, foot1x), (pad + 640, foot1x)], fill=(0, 255, 220), width=1)
    for col_idx, (_lbl, crop, _info) in enumerate(items):
        px = pad + 40 + col_idx * 150 + (100 - crop.width) // 2
        py = foot1x - crop.height
        sheet.paste(crop, (px, py), crop)

    contact_path = out_dir / "takes_contact.png"
    sheet.save(contact_path)
    (out_dir / "metrics.json").write_text(json.dumps(takes_info, indent=2), encoding="utf-8")
    print(json.dumps({"status": "ok", "contact": str(contact_path), "takes": takes_info}, indent=2))


def poll_background_job(job_id: str, api_key: str, *, poll_s: float = 3.0, max_wait_s: float = 240.0) -> dict[str, Any]:
    t0 = time.time()
    while time.time() - t0 < max_wait_s:
        res = api_request(f"{API_V2}/background-jobs/{job_id}", api_key=api_key, timeout=30)
        status = res.get("status")
        if status == "completed":
            return res
        if status in ("failed", "error", "cancelled"):
            raise RuntimeError(f"PixelLab job {job_id} failed: {json.dumps(res)[:600]}")
        time.sleep(poll_s)
    raise RuntimeError(f"PixelLab job {job_id} timed out after {max_wait_s}s")


def _pad_to_square(src: pathlib.Path, size: int = 128, foot_y: int = 118) -> pathlib.Path:
    from PIL import Image

    im = Image.open(src).convert("RGBA")
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    # Align horizontally centered and bottom feet on foot_y (clamped cleanly inside canvas)
    x = max(0, min(size - im.width, (size - im.width) // 2))
    y = max(0, min(size - im.height, foot_y - im.height))
    canvas.paste(im, (x, y), im)
    out = src.parent / f"{src.stem}_pad{size}.png"
    canvas.save(out)
    return out


def cmd_cleave_betweens(_args: argparse.Namespace) -> None:
    key = load_api_key()
    cleave_dir = ART_DIR / "sunforge_cleave"
    out_dir = cleave_dir / "gen-b-pixellab"
    out_dir.mkdir(parents=True, exist_ok=True)

    bal_before = api_request(f"{API_V2}/balance", api_key=key, timeout=20)
    print("BALANCE_BEFORE:", json.dumps(bal_before), flush=True)

    # Pad a1 and a4 cleanly onto 128x128 transparent canvases
    a1_pad = _pad_to_square(cleave_dir / "a" / "a1.png", size=128, foot_y=118)
    a4_pad = _pad_to_square(cleave_dir / "a" / "a4.png", size=128, foot_y=118)
    pal_warrior = encode_png_b64(ART_DIR / "pixel-sprite" / "warrior.png")
    pal_a4 = encode_png_b64(cleave_dir / "a" / "a4.png")

    jobs = [
        (
            "b1",
            a1_pad,
            pal_warrior,
            (
                "32-bit JRPG pixel art midpoint wind-up: keep exact same black-haired bronze-circlet "
                "obsidian-armored warrior face, body height, boots, and capeless back. Shift weight back "
                "as both hands lift the broad dark obsidian greatsword upright-vertical by his left shoulder "
                "(halfway to sweeping behind his back), molten amber blade vents brighter, crimson hip "
                "tabard swaying left. Crisp dark outline, no cape."
            ),
            44101,
        ),
        (
            "b2",
            a4_pad,
            pal_a4,
            (
                "32-bit JRPG pixel art midpoint follow-through after greatsword cleave: keep exact same "
                "black-haired bronze-circlet obsidian-armored warrior body, forward lunge, capeless back, "
                "and broad obsidian greatsword angled forward-down in both hands. Close mouth to fierce "
                "expression, plant both boots flat, shrink huge gold crescent slash arc to a small fading "
                "amber flame wisp and 6 pixel embers at the blade tip. Crisp dark outline, no cape."
            ),
            44202,
        ),
    ]

    results = []
    for name, src_pad, pal_b64, desc, seed in jobs:
        out_png = out_dir / f"{name}.png"
        meta_p = out_dir / f"{name}.json"
        if out_png.is_file() and meta_p.is_file():
            results.append(json.loads(meta_p.read_text()))
            continue
        payload = {
            "image": encode_png_b64(src_pad),
            "image_size": {"width": 128, "height": 128},
            "width": 128,
            "height": 128,
            "description": desc,
            "no_background": True,
            "text_guidance_scale": 8.0,
            "color_image": pal_b64,
            "seed": seed,
        }
        t0 = time.time()
        submit = api_request(f"{API_V2}/edit-image", method="POST", api_key=key, payload=payload, timeout=60)
        job_id = submit.get("background_job_id") or submit.get("id")
        if job_id:
            done = poll_background_job(job_id, key)
            lr = done.get("last_response") or {}
            img_obj = lr.get("image") or (lr.get("images", [None])[0] if isinstance(lr.get("images"), list) else None)
            if img_obj is None:
                raise RuntimeError(f"No image in completed job {job_id}: {json.dumps(done)[:600]}")
            usage = done.get("usage") or lr.get("usage")
        else:
            img_obj = submit["image"]
            usage = submit.get("usage")
        out_png.write_bytes(decode_b64_image(img_obj))
        meta = {"name": name, "elapsed_s": round(time.time() - t0, 2), "usage": usage, "file": str(out_png), "seed": seed}
        meta_p.write_text(json.dumps(meta, indent=2), encoding="utf-8")
        results.append(meta)
        print("BETWEEN_DONE:", json.dumps(meta), flush=True)
        time.sleep(1.5)

    bal_after = api_request(f"{API_V2}/balance", api_key=key, timeout=20)
    print("BALANCE_AFTER:", json.dumps(bal_after), flush=True)
    (out_dir / "run.json").write_text(
        json.dumps({"balance_before": bal_before, "balance_after": bal_after, "results": results}, indent=2),
        encoding="utf-8",
    )


def cmd_cleave_b1_v2(_args: argparse.Namespace) -> None:
    key = load_api_key()
    cleave_dir = ART_DIR / "sunforge_cleave"
    out_dir = cleave_dir / "gen-b-pixellab"
    out_dir.mkdir(parents=True, exist_ok=True)
    # Remove lime/violet hand dye from a2 first so PixelLab sees clean matte charcoal gauntlets
    import numpy as np
    from PIL import Image

    im = Image.open(cleave_dir / "a" / "a2.png").convert("RGBA")
    arr = np.array(im)
    # Map violet hand shades to dark charcoal steel gauntlet shades
    viol_map = {
        (74, 21, 128): (22, 26, 37),
        (106, 34, 176): (44, 48, 61),
        (138, 54, 224): (65, 68, 77),
        (166, 77, 255): (130, 140, 153),
        (217, 166, 255): (142, 150, 164),
    }
    for src_rgb, dst_rgb in viol_map.items():
        m = (arr[..., 0] == src_rgb[0]) & (arr[..., 1] == src_rgb[1]) & (arr[..., 2] == src_rgb[2])
        arr[m, :3] = dst_rgb
    a2_clean = out_dir / "a2_clean.png"
    Image.fromarray(arr, "RGBA").save(a2_clean)
    a2_pad = _pad_to_square(a2_clean, size=128, foot_y=118)
    pal_warrior = encode_png_b64(ART_DIR / "pixel-sprite" / "warrior.png")

    desc = (
        "32-bit JRPG pixel art mid wind-up frame: keep exact same black-haired bronze-circlet "
        "charcoal-obsidian armored warrior, crimson hip tabard, boots, capeless back, and DARK "
        "charcoal-obsidian greatsword blade with tiny gold dots along center spine (NOT a gold blade). "
        "Swing the dark greatsword halfway forward-upright across his torso (vertical in front of his "
        "chest) gripped with both dark charcoal armored hands. Crisp dark outline, no cape."
    )
    payload = {
        "image": encode_png_b64(a2_pad),
        "image_size": {"width": 128, "height": 128},
        "width": 128,
        "height": 128,
        "description": desc,
        "no_background": True,
        "text_guidance_scale": 8.0,
        "color_image": pal_warrior,
        "seed": 55109,
    }
    t0 = time.time()
    submit = api_request(f"{API_V2}/edit-image", method="POST", api_key=key, payload=payload, timeout=60)
    job_id = submit.get("background_job_id") or submit.get("id")
    if job_id:
        done = poll_background_job(job_id, key)
        lr = done.get("last_response") or {}
        img_obj = lr.get("image") or (lr.get("images", [None])[0] if isinstance(lr.get("images"), list) else None)
        usage = done.get("usage") or lr.get("usage")
    else:
        img_obj = submit["image"]
        usage = submit.get("usage")
    out_png = out_dir / "b1_v2.png"
    out_png.write_bytes(decode_b64_image(img_obj))
    bal_after = api_request(f"{API_V2}/balance", api_key=key, timeout=20)
    print(json.dumps({"name": "b1_v2", "elapsed_s": round(time.time() - t0, 2), "usage": usage, "file": str(out_png), "balance_after": bal_after}))


def main() -> None:
    parser = argparse.ArgumentParser(description="PixelLab Warrior sprite pipeline CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check", help="Check PixelLab balance")
    sub.add_parser("prepare-ref", help="Prepare 128x128 Archer style reference")
    p_s1 = sub.add_parser("stage1-takes", help="Generate 3 parallel Stage 1 Warrior takes via PixelLab v2")
    p_s1.add_argument("--out-name", default="master-takes-pixellab")
    p_cs = sub.add_parser("contact-sheet", help="Assemble Stage 1 side-by-side contact sheet")
    p_cs.add_argument("--out-name", default="master-takes-pixellab")
    sub.add_parser("cleave-betweens", help="Generate sunforge_cleave b1 and b2 via PixelLab v2 edit-image")
    sub.add_parser("cleave-b1-v2", help="Refine sunforge_cleave b1 from a2 via PixelLab v2 edit-image")

    args = parser.parse_args()
    if args.cmd == "check":
        cmd_check(args)
    elif args.cmd == "prepare-ref":
        cmd_prepare_ref(args)
    elif args.cmd == "stage1-takes":
        cmd_stage1_takes(args)
    elif args.cmd == "contact-sheet":
        cmd_contact_sheet(args)
    elif args.cmd == "cleave-betweens":
        cmd_cleave_betweens(args)
    elif args.cmd == "cleave-b1-v2":
        cmd_cleave_b1_v2(args)


if __name__ == "__main__":
    main()
