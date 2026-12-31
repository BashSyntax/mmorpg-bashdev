#!/usr/bin/env python3
"""
Thin Forge runner that loads GEMINI_API_KEY from workspace .env (stripping inline
comments, never printing or logging secrets) and invokes a generate2dsprite /
generate2dmedia / video2dsprite script cleanly.
"""
from __future__ import annotations

import os
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ENV_PATH = ROOT / ".env"
SKILLS_ROOT = pathlib.Path.home() / ".agents" / "skills"

SCRIPT_MAP = {
    "route_media": SKILLS_ROOT / "generate2dmedia" / "scripts" / "route_media.py",
    "forge_doctor": SKILLS_ROOT / "generate2dmedia" / "scripts" / "forge_doctor.py",
    "media_ledger": SKILLS_ROOT / "generate2dmedia" / "scripts" / "media_ledger.py",
    "master_still": SKILLS_ROOT / "generate2dsprite" / "scripts" / "master_still.py",
    "pixel_look": SKILLS_ROOT / "generate2dsprite" / "scripts" / "pixel_look.py",
    "painted_motion": SKILLS_ROOT / "generate2dsprite" / "scripts" / "painted_motion.py",
    "pixel_motion": SKILLS_ROOT / "video2dsprite" / "scripts" / "pixel_motion.py",
}


def load_env_key(name: str) -> str:
    if not ENV_PATH.is_file():
        raise SystemExit("error: .env not found in workspace root")
    for raw_line in ENV_PATH.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        if k.strip() != name:
            continue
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
    raise SystemExit(f"error: {name} not found or empty in .env")


def main() -> None:
    if len(sys.argv) < 2 or sys.argv[1] not in SCRIPT_MAP:
        opts = ", ".join(sorted(SCRIPT_MAP))
        raise SystemExit(f"usage: run_forge_gemini.py <{opts}> [args...]")
    tool = sys.argv[1]
    script = SCRIPT_MAP[tool]
    if not script.is_file():
        raise SystemExit(f"error: script not found: {script}")

    env = dict(os.environ)
    env["PYTHONUTF8"] = "1"
    env.pop("GOOGLE_API_KEY", None)
    env["GEMINI_API_KEY"] = load_env_key("GEMINI_API_KEY")

    proc = subprocess.run([sys.executable, str(script), *sys.argv[2:]], env=env)
    raise SystemExit(proc.returncode)


if __name__ == "__main__":
    main()
