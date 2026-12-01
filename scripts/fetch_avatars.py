"""Save profile photos from data.json's avatarUrl fields into avatars/.

Usage (from anywhere): python3 -I scripts/fetch_avatars.py
LinkedIn's image links are signed and expire, so this runs right after each ingest.
"""
import json, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
data_path = ROOT / "data.json"
data = json.load(open(data_path))
(ROOT / "avatars").mkdir(exist_ok=True)
saved = failed = 0
for p in data["people"]:
    url, local = p.get("avatarUrl"), ROOT / "avatars" / f"{p['id']}.jpg"
    if url and (not local.exists() or url != p.get("avatarFrom")):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            local.write_bytes(urllib.request.urlopen(req, timeout=15).read())
            p["avatarFrom"] = url
            saved += 1
        except Exception:
            failed += 1
    if local.exists():
        p["avatar"] = f"avatars/{p['id']}.jpg"
json.dump(data, open(data_path, "w"), indent=2, ensure_ascii=False)
print(f"avatars: {saved} saved, {failed} failed, {sum(1 for p in data['people'] if p.get('avatar'))} people have one")
