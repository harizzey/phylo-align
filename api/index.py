"""Vercel Python serverless entrypoint exposing FastAPI app."""

from __future__ import annotations

import os
from pathlib import Path
import sys

if os.environ.get("VERCEL"):
    os.environ.setdefault("PHYLOALIGN_DB_PATH", "/tmp/phyloalign.db")

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"

for path in (ROOT_DIR, BACKEND_DIR):
    path_str = str(path)
    if path_str not in sys.path:
        sys.path.insert(0, path_str)

from backend.main import app  # noqa: E402, F401
