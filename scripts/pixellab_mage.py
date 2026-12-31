#!/usr/bin/env python3
"""
Clean PixelLab v2 helper for the Aetheria Mage 8-direction 1x pixel sprite rebuild.
Reads `PIXELLAB_API_KEY` from `.env` (stripping inline `#` comments, never printing keys).
Supports sequential calls only (concurrency = 1) with local caching.
"""

from __future__ import annotations

import base64
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
API_BASE = "https://api.pixellab.ai/v2"


def load_api_key() -> str:
    key = os.environ.get("PIXELLAB_API_KEY", "").strip()
    if not key:
        env_path = ROOT / ".env"
        if env_path.exists():
            for line in env_path.read_text(encoding="utf-8").splitlines():
                s = line.strip()
                if s.startswith("PIXELLAB_API_KEY="):
                    val = s.split("=", 1)[1].split("#", 1)[0].strip().strip('"').strip("'")
                    if val:
                        key = val
                        break
    if not key:
        raise RuntimeError("PIXELLAB_API_KEY not found in .env or environment")
    return key


def api_request(method: str, path: str, payload: dict | None = None, timeout: int = 180) -> dict:
    key = load_api_key()
    url = f"{API_BASE}{path}"
    headers = {
        "Authorization": f"Bearer {key}",
        "Accept": "application/json",
    }
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode("utf-8")

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw)
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"PixelLab HTTP {e.code} on {method} {path}: {body[:800]}") from e


def encode_image_png(path: Path, size: tuple[int, int] | None = None, resample=Image.Resampling.LANCZOS) -> dict:
    im = Image.open(path).convert("RGBA")
    if size is not None and im.size != size:
        im = im.resize(size, resample)
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return {
        "type": "base64",
        "base64": base64.b64encode(buf.getvalue()).decode("ascii"),
        "format": "png",
    }


def decode_image_field(img_obj: dict) -> Image.Image:
    b64 = img_obj.get("base64")
    if b64:
        return Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGBA")
    url = img_obj.get("url")
    if url:
        with urllib.request.urlopen(url, timeout=60) as resp:
            return Image.open(io.BytesIO(resp.read())).convert("RGBA")
    raise RuntimeError(f"Unexpected image object keys: {list(img_obj.keys())}")


def poll_background_job(job_id: str, max_wait: int = 360) -> dict:
    t0 = time.time()
    while time.time() - t0 < max_wait:
        res = api_request("GET", f"/background-jobs/{job_id}")
        status = res.get("status")
        if status == "completed":
            return res
        if status in ("failed", "error"):
            raise RuntimeError(f"Job {job_id} failed: {json.dumps(res)[:600]}")
        time.sleep(3)
    raise TimeoutError(f"Job {job_id} timed out after {max_wait}s")


def cmd_balance() -> None:
    bal = api_request("GET", "/balance")
    print(json.dumps(bal, indent=2))


def cmd_openapi_summary() -> None:
    req = urllib.request.Request("https://api.pixellab.ai/v2/openapi.json")
    with urllib.request.urlopen(req, timeout=30) as resp:
        spec = json.loads(resp.read().decode("utf-8"))
    paths = sorted(spec.get("paths", {}).keys())
    for p in paths:
        methods = list(spec["paths"][p].keys())
        summaries = [spec["paths"][p][m].get("summary", "") for m in methods if isinstance(spec["paths"][p][m], dict)]
        print(f"{p:48s} {methods} — {' | '.join(summaries)}")


def cmd_edit_image(args: list[str]) -> None:
    """
    Usage: python3 scripts/pixellab_mage.py edit <out_png> <width> <height> <prompt_file> <ref_png...>
    Calls POST /v2/edit-image (supports 1..4 reference images, crisp pixel art output).
    """
    if len(args) < 5:
        raise SystemExit("Usage: edit <out_png> <width> <height> <prompt_file> <ref_png...>")
    out_png = Path(args[0])
    w, h = int(args[1]), int(args[2])
    desc = Path(args[3]).read_text(encoding="utf-8").strip()
    if len(desc) > 500:
        raise ValueError(f"PixelLab /v2/edit-image description exceeds 500 chars ({len(desc)} chars)")
    refs = []
    for rp in args[4:]:
        im = Image.open(rp).convert("RGBA")
        buf = io.BytesIO()
        im.save(buf, format="PNG")
        refs.append({
            "image": {
                "type": "base64",
                "base64": base64.b64encode(buf.getvalue()).decode("ascii"),
                "format": "png",
            },
            "width": im.width,
            "height": im.height,
        })
    payload = {
        "method": "edit_with_text",
        "edit_images": refs,
        "image_size": {"width": w, "height": h},
        "description": desc,
        "no_background": False,
    }
    res = api_request("POST", "/edit-image", payload)
    if "background_job_id" in res:
        res = poll_background_job(res["background_job_id"])
    img_field = res.get("image") or (res.get("last_response") or {}).get("image")
    if not img_field:
        raise RuntimeError(f"No image in response: {json.dumps(res)[:600]}")
    im = decode_image_field(img_field)
    out_png.parent.mkdir(parents=True, exist_ok=True)
    im.save(out_png)
    print(json.dumps({"saved": str(out_png), "size": list(im.size), "usage": res.get("usage")}))


def cmd_bitforge(args: list[str]) -> None:
    """
    Usage: python3 scripts/pixellab_mage.py bitforge <out_png> <width> <height> <prompt_file> [init_png] [init_strength] [style_png]
    Calls POST /v2/generate-image-bitforge or /v2/generate-image-v2.
    """
    if len(args) < 4:
        raise SystemExit("Usage: bitforge <out_png> <width> <height> <prompt_file> [init_png] [init_strength] [style_png]")
    out_png = Path(args[0])
    w, h = int(args[1]), int(args[2])
    desc = Path(args[3]).read_text(encoding="utf-8").strip()
    payload: dict = {
        "description": desc,
        "image_size": {"width": w, "height": h},
        "no_background": True,
        "outline": "single color outline",
        "shading": "detailed shading",
        "detail": "high detail",
        "view": "low top-down",
        "direction": "south-east",
    }
    if len(args) >= 5 and args[4] != "-":
        payload["init_image"] = encode_image_png(Path(args[4]), (w, h))
        payload["init_image_strength"] = int(args[5]) if len(args) >= 6 else 450
    if len(args) >= 7 and args[6] != "-":
        payload["style_image"] = encode_image_png(Path(args[6]))
        payload["style_strength"] = 45
    res = api_request("POST", "/generate-image-bitforge", payload)
    if "background_job_id" in res:
        res = poll_background_job(res["background_job_id"])
    img_field = res.get("image") or (res.get("last_response") or {}).get("image")
    im = decode_image_field(img_field)
    out_png.parent.mkdir(parents=True, exist_ok=True)
    im.save(out_png)
    print(json.dumps({"saved": str(out_png), "size": list(im.size), "usage": res.get("usage")}))


def cmd_pro_flash_char(args: list[str]) -> None:
    """
    Usage: python3 scripts/pixellab_mage.py pro-flash-char <out_dir> <first_frame_png> <prompt_file> [palette_json] [name]
    Calls POST /v2/create-character-pro-flash (reuses south first_frame, pays only for 8-dir rotations = 2.0 gen),
    polls the background job, fetches GET /v2/characters/{character_id}, and saves all 8 directional PNGs.
    """
    if len(args) < 3:
        raise SystemExit("Usage: pro-flash-char <out_dir> <first_frame_png> <prompt_file> [palette_json] [name]")
    out_dir = Path(args[0])
    out_dir.mkdir(parents=True, exist_ok=True)
    ff_path = Path(args[1])
    ff_im = Image.open(ff_path).convert("RGBA")
    desc = Path(args[2]).read_text(encoding="utf-8").strip()
    if len(desc) > 2000:
        raise ValueError(f"Description exceeds 2000 chars ({len(desc)} chars)")
    palette_colors = None
    if len(args) >= 4 and args[3] != "-":
        pdata = json.loads(Path(args[3]).read_text(encoding="utf-8"))
        palette_colors = pdata["colors"] if isinstance(pdata, dict) else pdata
    char_name = args[4] if len(args) >= 5 else "mage_prismatic"

    payload: dict = {
        "first_frame": encode_image_png(ff_path),
        "first_frame_direction": "south",
        "description": desc,
        "name": char_name,
        "view": "low top-down",
        "n_directions": 8,
        "template_id": "mannequin",
    }
    if palette_colors:
        payload["target_palette"] = {"colors": palette_colors}

    print(json.dumps({
        "submitting": "/create-character-pro-flash",
        "first_frame_size": [ff_im.width, ff_im.height],
        "view": payload["view"],
        "n_directions": payload["n_directions"],
        "palette_count": len(palette_colors) if palette_colors else 0,
        "desc_len": len(desc),
    }), flush=True)

    res = api_request("POST", "/create-character-pro-flash", payload, timeout=180)
    (out_dir / "submit_response.json").write_text(json.dumps(res, indent=2), encoding="utf-8")
    job_id = res.get("background_job_id")
    char_id = res.get("character_id")
    print(json.dumps({"submitted": True, "job_id": job_id, "character_id": char_id, "estimated_generations": res.get("estimated_generations")}), flush=True)

    if job_id:
        job_res = poll_background_job(job_id, max_wait=420)
        (out_dir / "job_response.json").write_text(json.dumps(job_res, indent=2), encoding="utf-8")
        if not char_id:
            char_id = (job_res.get("last_response") or {}).get("character_id")
    else:
        job_res = res

    if not char_id:
        raise RuntimeError(f"No character_id returned: {json.dumps(job_res)[:600]}")

    char_detail = api_request("GET", f"/characters/{char_id}", timeout=60)
    (out_dir / "character_detail.json").write_text(json.dumps(char_detail, indent=2), encoding="utf-8")

    rot_urls = char_detail.get("rotation_urls") or {}
    saved_dirs = {}
    for dname, url in sorted(rot_urls.items()):
        if not url:
            continue
        dl_req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(dl_req, timeout=60) as resp:
            raw = resp.read()
        p = out_dir / f"{dname}.png"
        p.write_bytes(raw)
        im = Image.open(io.BytesIO(raw)).convert("RGBA")
        saved_dirs[dname] = {"path": str(p), "size": list(im.size)}

    bal = api_request("GET", "/balance", timeout=30)
    (out_dir / "balance_after.json").write_text(json.dumps(bal, indent=2), encoding="utf-8")

    print(json.dumps({
        "status": "ok",
        "character_id": char_id,
        "directions_saved": saved_dirs,
        "job_usage": job_res.get("usage"),
        "balance_after": bal,
    }, indent=2))


def cmd_pro_flash_edit(args: list[str]) -> None:
    """
    Usage: python3 scripts/pixellab_mage.py pro-flash-edit <out_dir> <input_png> <prompt_file> [ref_png]
    Calls POST /v2/edit-image-pro-flash with no_background=True and use_color_palette_correction=True,
    polls /v2/background-jobs/{id}, saves the edited PNG, and logs balance_after.
    """
    if len(args) < 3:
        raise SystemExit("Usage: pro-flash-edit <out_dir> <input_png> <prompt_file> [ref_png]")
    out_dir = Path(args[0])
    out_dir.mkdir(parents=True, exist_ok=True)
    in_path = Path(args[1])
    in_im = Image.open(in_path).convert("RGBA")
    desc = Path(args[2]).read_text(encoding="utf-8").strip()
    if len(desc) > 4000:
        raise ValueError(f"Description exceeds 4000 chars ({len(desc)} chars)")

    payload: dict = {
        "image": encode_image_png(in_path),
        "method": "text",
        "description": desc,
        "no_background": True,
        "use_color_palette_correction": True,
    }
    if len(args) >= 4 and args[3] != "-":
        payload["method"] = "reference"
        payload["reference_image"] = encode_image_png(Path(args[3]))

    print(json.dumps({
        "submitting": "/edit-image-pro-flash",
        "input_size": [in_im.width, in_im.height],
        "method": payload["method"],
        "no_background": payload["no_background"],
        "use_color_palette_correction": payload["use_color_palette_correction"],
        "desc_len": len(desc),
    }), flush=True)

    res = api_request("POST", "/edit-image-pro-flash", payload, timeout=180)
    (out_dir / "submit_response.json").write_text(json.dumps(res, indent=2), encoding="utf-8")
    job_id = res.get("background_job_id")
    print(json.dumps({
        "submitted": True,
        "job_id": job_id,
        "image_id": res.get("image_id"),
        "source_image_id": res.get("source_image_id"),
        "estimated_generations": res.get("estimated_generations"),
    }), flush=True)

    job_res = poll_background_job(job_id, max_wait=420) if job_id else res
    (out_dir / "job_response.json").write_text(json.dumps(job_res, indent=2), encoding="utf-8")

    lr = job_res.get("last_response") or {}
    saved_path = out_dir / "edited.png"
    img_url = lr.get("image_url") or (lr.get("storage_url")) or (lr.get("image") or {}).get("url")
    img_obj = lr.get("image") or (lr.get("images")[0] if isinstance(lr.get("images"), list) and lr.get("images") else None)
    if img_url:
        dl_req = urllib.request.Request(img_url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(dl_req, timeout=60) as resp:
            raw = resp.read()
        saved_path.write_bytes(raw)
        im = Image.open(io.BytesIO(raw)).convert("RGBA")
    elif isinstance(img_obj, dict):
        im = decode_image_field(img_obj)
        im.save(saved_path)
    else:
        raise RuntimeError(f"Could not locate output image in job response keys={list(lr.keys())}")

    bal = api_request("GET", "/balance", timeout=30)
    (out_dir / "balance_after.json").write_text(json.dumps(bal, indent=2), encoding="utf-8")
    print(json.dumps({
        "status": "ok",
        "saved": str(saved_path),
        "size": list(im.size),
        "source_image_id": lr.get("source_image_id") or res.get("source_image_id"),
        "job_usage": job_res.get("usage"),
        "balance_after": bal,
    }, indent=2))


def cmd_rotate(args: list[str]) -> None:
    """
    Usage: python3 scripts/pixellab_mage.py rotate <out_png> <from_png> <from_dir> <to_dir> [guidance=5.0] [color_png]
    Calls POST /v2/rotate at the input PNG's exact native size (128x128) with low top-down view.
    """
    if len(args) < 4:
        raise SystemExit("Usage: rotate <out_png> <from_png> <from_dir> <to_dir> [guidance=5.0] [color_png]")
    out_png = Path(args[0])
    from_png = Path(args[1])
    from_dir = args[2]
    to_dir = args[3]
    guidance = float(args[4]) if len(args) >= 5 else 5.0
    color_png = Path(args[5]) if len(args) >= 6 and args[5] != "-" else from_png

    im_in = Image.open(from_png).convert("RGBA")
    payload: dict = {
        "image_size": {"width": im_in.width, "height": im_in.height},
        "from_view": "low top-down",
        "to_view": "low top-down",
        "from_direction": from_dir,
        "to_direction": to_dir,
        "from_image": encode_image_png(from_png),
        "color_image": encode_image_png(color_png),
        "image_guidance_scale": guidance,
    }
    res = api_request("POST", "/rotate", payload, timeout=180)
    if "background_job_id" in res:
        res = poll_background_job(res["background_job_id"], max_wait=300)
    img_field = res.get("image") or (res.get("last_response") or {}).get("image")
    if not img_field:
        raise RuntimeError(f"No image in /rotate response: {json.dumps(res)[:600]}")
    im_out = decode_image_field(img_field)
    out_png.parent.mkdir(parents=True, exist_ok=True)
    im_out.save(out_png)
    bal = api_request("GET", "/balance", timeout=30)
    print(json.dumps({
        "status": "ok",
        "saved": str(out_png),
        "size": list(im_out.size),
        "from_dir": from_dir,
        "to_dir": to_dir,
        "usage": res.get("usage"),
        "balance_after": bal,
    }, indent=2))


def cmd_animate_v3(args: list[str]) -> None:
    """
    Usage: python3 scripts/pixellab_mage.py animate-v3 <out_dir> <first_frame_png> <prompt_file> <frame_count> [last_frame_png|-] [drift_threshold|-]
    Calls POST /v2/animate-with-text-v3 (no_background=True), polls background job,
    saves f00.png..fNN.png + strip.png, and logs exact usage and balance_after.
    """
    if len(args) < 4:
        raise SystemExit("Usage: animate-v3 <out_dir> <first_frame_png> <prompt_file> <frame_count> [last_frame_png|-] [drift_threshold|-]")
    out_dir = Path(args[0])
    out_dir.mkdir(parents=True, exist_ok=True)
    ff_path = Path(args[1])
    ff_im = Image.open(ff_path).convert("RGBA")
    action = Path(args[2]).read_text(encoding="utf-8").strip()
    frame_count = int(args[3])
    lf_arg = args[4] if len(args) >= 5 else "-"
    dt_arg = args[5] if len(args) >= 6 else "-"

    payload: dict = {
        "first_frame": encode_image_png(ff_path),
        "action": action,
        "frame_count": frame_count,
        "no_background": True,
        "enhance_prompt": False,
        "write_out_short_action": False,
    }
    if lf_arg != "-":
        payload["last_frame"] = encode_image_png(Path(lf_arg))
    if dt_arg != "-":
        payload["drift_threshold"] = float(dt_arg)

    print(json.dumps({
        "submitting": "/animate-with-text-v3",
        "size": [ff_im.width, ff_im.height],
        "frame_count": frame_count,
        "has_last_frame": "last_frame" in payload,
        "action_len": len(action),
    }), flush=True)

    res = api_request("POST", "/animate-with-text-v3", payload, timeout=180)
    (out_dir / "submit_response.json").write_text(json.dumps(res, indent=2), encoding="utf-8")
    job_id = res.get("background_job_id")
    print(json.dumps({"submitted": True, "job_id": job_id, "usage": res.get("usage")}), flush=True)

    job_res = poll_background_job(job_id, max_wait=420) if job_id else res
    (out_dir / "job_response.json").write_text(json.dumps(job_res, indent=2), encoding="utf-8")

    lr = job_res.get("last_response") or {}
    raw_imgs = lr.get("images") or []
    if not raw_imgs:
        raise RuntimeError(f"No images in animate-with-text-v3 response keys={list(lr.keys())}")

    saved = []
    pil_frames = []
    for i, item in enumerate(raw_imgs):
        if isinstance(item, dict) and item.get("url") and not item.get("base64"):
            dl_req = urllib.request.Request(item["url"], headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(dl_req, timeout=60) as resp:
                im = Image.open(io.BytesIO(resp.read())).convert("RGBA")
        elif isinstance(item, str):
            im = Image.open(io.BytesIO(base64.b64decode(item))).convert("RGBA")
        else:
            im = decode_image_field(item)
        fp = out_dir / f"raw_{i:02d}.png"
        im.save(fp)
        saved.append(str(fp))
        pil_frames.append(im)

    strip = Image.new("RGBA", (ff_im.width * len(pil_frames), ff_im.height), (0, 0, 0, 0))
    for i, im in enumerate(pil_frames):
        strip.paste(im, (i * ff_im.width, 0))
    strip.save(out_dir / "raw_strip.png")

    bal = api_request("GET", "/balance", timeout=30)
    (out_dir / "balance_after.json").write_text(json.dumps(bal, indent=2), encoding="utf-8")
    print(json.dumps({
        "status": "ok",
        "frame_count_returned": len(pil_frames),
        "saved_strip": str(out_dir / "raw_strip.png"),
        "job_usage": job_res.get("usage"),
        "balance_after": bal,
    }, indent=2))


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("Commands: balance | openapi | edit | bitforge | pro-flash-char | pro-flash-edit | rotate | animate-v3")
    cmd = sys.argv[1]
    if cmd == "balance":
        cmd_balance()
    elif cmd == "openapi":
        cmd_openapi_summary()
    elif cmd == "edit":
        cmd_edit_image(sys.argv[2:])
    elif cmd == "bitforge":
        cmd_bitforge(sys.argv[2:])
    elif cmd == "pro-flash-char":
        cmd_pro_flash_char(sys.argv[2:])
    elif cmd == "pro-flash-edit":
        cmd_pro_flash_edit(sys.argv[2:])
    elif cmd == "rotate":
        cmd_rotate(sys.argv[2:])
    elif cmd == "animate-v3":
        cmd_animate_v3(sys.argv[2:])
    else:
        raise SystemExit(f"Unknown command: {cmd}")


if __name__ == "__main__":
    main()
