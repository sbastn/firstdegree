"""Move the newest firstdegree capture from ~/Downloads into captures/ and merge it.

Usage (from the repo root): python3 -I scripts/ingest_latest.py
Prints the run's numbers. Exits 1 if there is no capture waiting in Downloads.
"""
import json, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
downloads = sorted(Path.home().joinpath("Downloads").glob("firstdegree-capture-*.json"), key=lambda p: p.stat().st_mtime)
if not downloads:
    sys.exit("No firstdegree-capture-*.json in ~/Downloads. Click “Done doomscrolling” in the LinkedIn tab first.")

src = downloads[-1]
json.load(open(src))  # fail loudly on a half-written file
dest = ROOT / "captures" / src.name.replace("firstdegree-capture-", "")
dest.parent.mkdir(exist_ok=True)
shutil.move(str(src), dest)
print(f"captured: {dest.relative_to(ROOT)}", flush=True)
subprocess.run([sys.executable, "-I", str(ROOT / "scripts" / "build_data.py"), str(dest), str(ROOT / "data.json")], check=True)

subprocess.run([sys.executable, "-I", str(ROOT / "scripts" / "fetch_avatars.py")], check=True)
