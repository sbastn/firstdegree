"""Save profile photos and post images from data.json into avatars/ and media/.

Usage (from anywhere): python3 -I scripts/fetch_images.py
LinkedIn's image links are signed and expire, so this runs right after each ingest.
"""
import hashlib, json, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
data_path = ROOT / "data.json"
data = json.load(open(data_path))
(ROOT / "avatars").mkdir(exist_ok=True)
(ROOT / "media").mkdir(exist_ok=True)


def fetch(url, dest):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    dest.write_bytes(urllib.request.urlopen(req, timeout=15).read())


saved = failed = 0
for p in data["people"]:
    url, local = p.get("avatarUrl"), ROOT / "avatars" / f"{p['id']}.jpg"
    if url and (not local.exists() or url != p.get("avatarFrom")):
        try:
            fetch(url, local)
            p["avatarFrom"] = url
            saved += 1
        except Exception:
            failed += 1
    if local.exists():
        p["avatar"] = f"avatars/{p['id']}.jpg"

# Post images, named by their link without the expiring signature, so the same
# image seen in two runs (or on a post and a reaction to it) is saved once.
m_saved = m_failed = m_have = 0
for p in data["people"]:
    for k in ("posts", "reactions", "comments"):
        for item in p[k]:
            for m in item.get("media") or []:
                name = hashlib.sha1(m["src"].split("?")[0].encode()).hexdigest()[:16] + ".jpg"
                local = ROOT / "media" / name
                if not local.exists():
                    try:
                        fetch(m["src"], local)
                        m_saved += 1
                    except Exception:
                        m_failed += 1
                if local.exists():
                    m["file"] = f"media/{name}"
                    m_have += 1
json.dump(data, open(data_path, "w"), indent=2, ensure_ascii=False)
print(f"avatars: {saved} saved, {failed} failed, {sum(1 for p in data['people'] if p.get('avatar'))} people have one")
print(f"post images: {m_saved} saved, {m_failed} failed, {m_have} on items")
