#!/usr/bin/env python3
"""
Strictly sequential (concurrency=1) runner for Cleric 4-direction api:gemini waves.
Retries transient HTTP 503/timeout up to 3 times with backoff; skips already-completed dirs.
"""
from __future__ import annotations
import json, subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RUNNER = ROOT / "scripts/run_gemini_route.py"


def run_one(prompt_file: Path, refs: list[Path], out_dir: Path) -> bool:
    if (out_dir / "generated.jpg").exists() or (out_dir / "generated.png").exists():
        print(f"SKIP (already exists): {out_dir}")
        return True
    cmd = [
        sys.executable,
        str(RUNNER),
        "image",
        "--route",
        "gemini",
        "--prompt-file",
        str(prompt_file),
    ]
    for r in refs:
        cmd.extend(["--reference", str(r)])
    cmd.extend(["--size", "1536x1024", "--out-dir", str(out_dir)])

    for attempt in range(1, 4):
        print(f"RUN [{attempt}/3]: {out_dir.relative_to(ROOT)}", flush=True)
        # Clean partial failed dir if retrying
        if attempt > 1 and out_dir.exists():
            import shutil
            shutil.rmtree(out_dir)
        t0 = time.time()
        p = subprocess.run(cmd, cwd=str(ROOT), capture_output=True, text=True)
        dt = time.time() - t0
        if p.returncode == 0:
            print(f"OK ({dt:.1f}s): {p.stdout.strip().splitlines()[-1]}", flush=True)
            time.sleep(1.5)
            return True
        err = (p.stdout + "\n" + p.stderr).strip()
        print(f"ERR ({dt:.1f}s): {err[:400]}", flush=True)
        if "503" in err or "UNAVAILABLE" in err or "NO_IMAGE" in err or "timed out" in err.lower() or "429" in err:
            wait = 5 * attempt
            print(f"Transient error, sleeping {wait}s before retry...", flush=True)
            time.sleep(wait)
        else:
            return False
    return False


def main() -> None:
    wave = sys.argv[1]
    dirs = sys.argv[2:] or ["s", "e", "ne", "n"]
    jobs: list[tuple[Path, list[Path], Path]] = []

    if wave == "idle_k":
        for d in dirs:
            ask = ROOT / f"art/cleric/anim_{d}/idle_breath/ask-k"
            jobs.append((ask / "prompt.txt", [ask / "1-sprite.png", ask / "2-size.png"], ROOT / f"art/cleric/anim_{d}/idle_breath/gen-k"))
    elif wave == "walk_k":
        for d in dirs:
            ask = ROOT / f"art/cleric/anim_{d}/cleric_walk/ask-k"
            jobs.append((ask / "prompt.txt", [ask / "1-sprite.png", ask / "2-size.png"], ROOT / f"art/cleric/anim_{d}/cleric_walk/gen-k"))
    elif wave == "walk_s":
        for d in dirs:
            ask = ROOT / f"art/cleric/anim_{d}/cleric_walk/ask-s"
            jobs.append((ask / "prompt.txt", [ask / "1-half.png", ask / "2-sprite.png"], ROOT / f"art/cleric/anim_{d}/cleric_walk/gen-s"))
    elif wave == "cast_k":
        for d in dirs:
            ask = ROOT / f"art/cleric/anim_{d}/radiant_cast/ask-k"
            jobs.append((ask / "prompt.txt", [ask / "1-sprite.png", ask / "2-size.png"], ROOT / f"art/cleric/anim_{d}/radiant_cast/gen-k"))
    elif wave == "cast_a":
        for d in dirs:
            ask = ROOT / f"art/cleric/anim_{d}/radiant_cast/ask-a"
            jobs.append((ask / "prompt.txt", [ask / "1-rough.png", ask / "2-sprite.png"], ROOT / f"art/cleric/anim_{d}/radiant_cast/gen-a"))
    elif wave == "cast_b":
        for d in dirs:
            ask = ROOT / f"art/cleric/anim_{d}/radiant_cast/ask-b"
            jobs.append((ask / "prompt.txt", [ask / "1-before.png", ask / "2-after.png", ask / "3-sprite.png"], ROOT / f"art/cleric/anim_{d}/radiant_cast/gen-b"))
    else:
        raise SystemExit(f"Unknown wave: {wave}")

    for pf, refs, out_d in jobs:
        ok = run_one(pf, refs, out_d)
        if not ok:
            raise SystemExit(f"Wave {wave} aborted on {out_d}")
    print(f"=== WAVE {wave} COMPLETE ({len(jobs)} jobs) ===")


if __name__ == "__main__":
    main()
