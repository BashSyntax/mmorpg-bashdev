#!/usr/bin/env python3
"""
Thin wrapper that loads GEMINI_API_KEY from `.env` into subprocess env (never printing it)
and forwards arguments to generate2dmedia/scripts/route_media.py.
"""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ROUTE_MEDIA = Path("/Users/bash/.agents/skills/generate2dmedia/scripts/route_media.py")


def load_env_key(name: str) -> str:
    val = os.environ.get(name, "").strip()
    if val:
        return val
    env_file = ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            s = line.strip()
            if s.startswith(f"{name}="):
                raw = s.split("=", 1)[1].split("#", 1)[0].strip().strip('"').strip("'")
                if raw:
                    return raw
    raise RuntimeError(f"{name} not found in .env or environment")


def main() -> None:
    env = os.environ.copy()
    env["GEMINI_API_KEY"] = load_env_key("GEMINI_API_KEY")
    cmd = [sys.executable, str(ROUTE_MEDIA), *sys.argv[1:]]
    proc = subprocess.run(cmd, env=env, cwd=str(ROOT))
    raise SystemExit(proc.returncode)


if __name__ == "__main__":
    main()
