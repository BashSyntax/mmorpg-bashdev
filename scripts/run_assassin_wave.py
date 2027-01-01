#!/usr/bin/env python3
"""
Strictly sequential (concurrency=1) runner for Assassin api:gemini Phase 3 waves.
Retries transient HTTP 503/NO_IMAGE/timeout up to 3 times with backoff; skips completed dirs.
"""
from __future__ import annotations

import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RUNNER = ROOT / "scripts/run_gemini_route.py"


def run_one(prompt_file: Path, refs: list[Path], out_dir: Path) -> bool:
    if (out_dir / "generated.jpg").exists() or (out_dir / "generated.png").exists():
        print(f"SKIP (already exists): {out_dir.relative_to(ROOT)}", flush=True)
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
        if attempt > 1 and out_dir.exists():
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
        if any(k in err for k in ("503", "UNAVAILABLE", "NO_IMAGE", "429", "timed out")):
            wait = 5 * attempt
            print(f"Transient error, sleeping {wait}s before retry...", flush=True)
            time.sleep(wait)
        else:
            return False
    return False


def main() -> None:
    wave = sys.argv[1]
    dirs = sys.argv[2:] or ["se"]
    jobs: list[tuple[Path, list[Path], Path]] = []

    for d in dirs:
        base = ROOT / f"art/assassin/anim_{d}"
        if wave == "idle_k":
            ask = base / "idle_breath/ask-k"
            jobs.append((ask / "prompt.txt", [ask / "1-sprite.png", ask / "2-size.png"], base / "idle_breath/gen-k"))
        elif wave == "walk_k":
            ask = base / "assassin_walk/ask-k"
            jobs.append((ask / "prompt.txt", [ask / "1-sprite.png", ask / "2-size.png"], base / "assassin_walk/gen-k"))
        elif wave == "walk_s":
            ask = base / "assassin_walk/ask-s"
            jobs.append((ask / "prompt.txt", [ask / "1-half.png", ask / "2-sprite.png"], base / "assassin_walk/gen-s"))
        elif wave == "slash_k":
            ask = base / "eclipse_slash/ask-k"
            jobs.append((ask / "prompt.txt", [ask / "1-sprite.png", ask / "2-size.png"], base / "eclipse_slash/gen-k"))
        elif wave == "slash_a":
            ask = base / "eclipse_slash/ask-a"
            jobs.append((ask / "prompt.txt", [ask / "1-rough.png", ask / "2-sprite.png"], base / "eclipse_slash/gen-a"))
        elif wave == "slash_b":
            ask = base / "eclipse_slash/ask-b"
            jobs.append((ask / "prompt.txt", [ask / "1-before.png", ask / "2-after.png", ask / "3-sprite.png"], base / "eclipse_slash/gen-b"))
        else:
            raise SystemExit(f"Unknown wave: {wave}")

    for pf, refs, out_d in jobs:
        if not run_one(pf, refs, out_d):
            raise SystemExit(f"Wave {wave} aborted on {out_d}")
    print(f"=== WAVE {wave} COMPLETE ({len(jobs)} jobs) ===")


if __name__ == "__main__":
    main()
