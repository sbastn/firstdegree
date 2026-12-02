"""Pack a network captured before the extension into a backup the extension can import.

Usage (from the repo root): python3 -I scripts/export_backup.py
Reads data.json, config.json, captures/, avatars/ and media/, and writes
firstdegree-backup-<date>.json. In the extension, open Stats and click Import backup.
"""
import base64, datetime, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if not (ROOT / "data.json").exists():
    sys.exit("No data.json here, so there's nothing to move into the extension.")

data = json.load(open(ROOT / "data.json"))
try:
    me = json.load(open(ROOT / "config.json")).get("me") or []
except FileNotFoundError:
    me = []
captures = [json.load(open(f)) for f in sorted((ROOT / "captures").glob("*.json"))]
images = {}
for folder in ("avatars", "media"):
    for f in sorted((ROOT / folder).glob("*.jpg")):
        images[f"{folder}/{f.name}"] = "data:image/jpeg;base64," + base64.b64encode(f.read_bytes()).decode()

backup = {"format": "firstdegree-backup", "version": 1, "exportedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
          "me": [me] if isinstance(me, str) else me, "data": data, "captures": captures, "images": images}
out = ROOT / f"firstdegree-backup-{datetime.date.today()}.json"
json.dump(backup, open(out, "w"))  # ASCII: captures can hold half an emoji, cut by the watcher
print(f"{out.name}: {len(data['people'])} people, {len(captures)} captures, {len(images)} images")
