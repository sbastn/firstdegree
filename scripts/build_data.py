"""Merge a watcher capture into data.json.

Usage: python3 -I scripts/build_data.py captures/2026-12-01.json [data.json]

Sorts each feed item into: your people's posts, their reactions and comments,
or noise (promoted, suggested, outside your network, pages, LinkedIn prompts).
data.json accumulates across runs; items are de-duplicated.
"""
import json, re, sys, unicodedata
from pathlib import Path

CONFIG = Path(__file__).resolve().parent.parent / "config.json"
SETUP = (f"Missing your name in {CONFIG.name}. Copy config.example.json to config.json and set \"me\" "
         "to your name as LinkedIn shows it, so your own activity doesn't count as a connection's.")


def load_self():
    """Your name(s), lowercased: your own posts and reactions stay out of your network."""
    try:
        me = json.load(open(CONFIG)).get("me")
    except FileNotFoundError:
        sys.exit(SETUP)
    names = {n.strip().lower() for n in ([me] if isinstance(me, str) else me or []) if n.strip()}
    if not names or names == {"your name"}:
        sys.exit(SETUP)
    return names


def slug(name, url):
    m = re.search(r"/in/([^/]+)/?", url or "")
    if m:
        return m.group(1).lower()
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def split_names(s):
    """'A and B', 'A, B and C', 'A and 3 others' -> the named people. Keeps 'Sayan, PhD' together."""
    head = re.sub(r"\s+and\s+\d+\s+others?$", "", s or "", flags=re.I)
    out = []
    for part in (x.strip() for x in re.split(r",\s+|\s+and\s+", head) if x.strip()):
        if out and re.fullmatch(r"PhD|MBA|CFA|PMP|MD|Jr\.?|Sr\.?|[A-Z]{2,6}", part):
            out[-1] += ", " + part
        else:
            out.append(part)
    return out


def first_line(text, n=140):
    line = next((l for l in (text or "").split("\n") if l.strip() and l.strip() != "Promoted"), "")
    return line if len(line) <= n else line[: n - 1].rstrip() + "…"


def main(capture_path, data_path="data.json"):
    SELF = load_self()
    cap = json.load(open(capture_path))
    captured_at = cap["capturedAt"][:16]
    data_file = Path(data_path)
    data = json.load(open(data_file)) if data_file.exists() else {"people": [], "runs": []}
    people = {p["id"]: p for p in data["people"]}

    def person(name, url, relation, headline="", avatar=""):
        pid = slug(name, url)
        p = people.setdefault(pid, {"id": pid, "name": name, "headline": headline, "relation": relation,
                                    "profileUrl": url or "", "posts": [], "reactions": [], "comments": []})
        if headline and not p["headline"]:
            p["headline"] = headline
        if relation == "connection":
            p["relation"] = "connection"  # a confirmed 1st-degree badge wins
        if url and not p["profileUrl"]:
            p["profileUrl"] = url
        if avatar:
            p["avatarUrl"] = avatar  # newest wins: LinkedIn image URLs expire
        return p

    def add(lst, item, key):
        old = next((x for x in lst if key(x) == key(item)), None)
        if old is None:
            lst.append(item)
        elif item.get("media") and not old.get("media"):
            old["media"] = item["media"]  # a later run saw images that hadn't loaded before

    # A link guessed from page data can leak across items. Any link attached to more
    # than one distinct post is wrong for all of them, so drop it.
    # Captures from before 2026-12-01's fix guessed links from page data; keep only
    # links the watcher read from the item itself or from its reaction button.
    for r in cap["items"]:
        if not (r.get("trusted") or r.get("linkSource")):
            r["url"] = ""
    owners = {}
    for r in cap["items"]:
        if r.get("url"):
            owners.setdefault(r["url"], set()).add(((r.get("author") or {}).get("name"), (r.get("text") or "")[:80]))
    shared = {u for u, o in owners.items() if len(o) > 1}
    for r in cap["items"]:
        if r.get("url") in shared:
            r["url"] = ""
    if shared:
        print(f"dropped {len(shared)} link(s) shared by different posts")

    stats = dict(total=0, connection_posts=0, following_posts=0, network_activity=0,
                 promoted=0, suggested=0, outside=0, pages=0, prompts=0)

    for r in cap["items"]:
        stats["total"] += 1
        label, action = r.get("label") or "", r.get("action") or ""
        a = r.get("actor") or {}
        au = r.get("author") or {}
        actor, adeg, aurl = a.get("name"), a.get("degree"), a.get("url")
        name, deg, url, headline = au.get("name", ""), au.get("degree"), au.get("url", ""), au.get("headline", "")
        button, date, text, link = r.get("button"), r.get("date"), r.get("text", ""), r.get("url", "")
        media = [{"src": m["src"], "kind": m.get("kind", "image"), "alt": m.get("alt", "")} for m in r.get("media") or []]

        if label == "promoted":
            stats["promoted"] += 1; continue
        if label == "suggested":
            stats["suggested"] += 1; continue

        if actor and action:
            # Someone in your network acted on a post. LinkedIn shows these for people
            # you're connected to or follow; without a badge, assume a connection.
            # A grouped header ("A and B like this") becomes one entry per person.
            actors = r.get("actors") or [{"name": n} for n in split_names(actor)]
            if len(actors) == 1 and not r.get("actors"):
                actors = [{"name": actors[0]["name"], "url": aurl, "avatar": a.get("avatar", "")}]
            actors = [x for x in actors if x["name"].lower() not in SELF]
            if not actors:
                continue
            stats["network_activity"] += 1
            snippet = first_line(text)
            for x in actors:
                p = person(x["name"], x.get("url"), "connection" if adeg in ("1st", None) else "following", avatar=x.get("avatar", ""))
                if action == "comment":
                    add(p["comments"], {"date": r.get("commentDate") or captured_at, "postDate": date, "firstSeen": captured_at,
                                        "text": r.get("comment") or "", "onPostBy": name, "snippet": snippet, "url": link, "media": media},
                        lambda x: (x["url"] or x["snippet"], x["text"]))
                else:
                    add(p["reactions"], {"date": captured_at, "postDate": date, "firstSeen": captured_at, "kind": action,
                                         "onPostBy": name, "snippet": snippet, "url": link, "media": media},
                        lambda x: (x["url"] or x["snippet"], x["kind"]))
            continue

        if not date and not deg:
            # No author badge and no timestamp: a company page or a LinkedIn prompt.
            if "/company/" in (url or "") and not button:
                stats["pages"] += 1
            else:
                stats["prompts"] += 1
            continue
        if name.lower() in SELF:
            continue
        if deg == "1st":
            p = person(name, url, "connection", headline, au.get("avatar", "")); stats["connection_posts"] += 1
        elif not button and deg:
            p = person(name, url, "following", headline, au.get("avatar", "")); stats["following_posts"] += 1  # no Follow button: you follow them
        else:
            stats["outside"] += 1; continue
        add(p["posts"], {"date": date or captured_at, "firstSeen": captured_at, "text": text, "url": link, "media": media},
            lambda x: x["url"] or x["text"][:80])

    for p in people.values():
        for k in ("posts", "reactions", "comments"):
            p[k].sort(key=lambda x: x["date"], reverse=True)

    data["people"] = sorted(people.values(), key=lambda p: p["name"])
    data["synthetic"] = False
    # One entry per capture: ingesting the same file again replaces its numbers.
    runs = [r for r in data.get("runs", []) if r["capturedAt"] != captured_at]
    data["runs"] = sorted(runs + [{"capturedAt": captured_at, **stats}], key=lambda r: r["capturedAt"])
    data["capturedAt"] = data["runs"][-1]["capturedAt"]  # the newest capture, even when an older one is re-ingested
    json.dump(data, open(data_file, "w"), indent=2, ensure_ascii=False)

    # Quality: things that point at a watcher problem rather than a quiet feed.
    mine = [r for r in cap["items"] if r.get("actor") or (r.get("author") or {}).get("degree") == "1st"]
    no_link = sum(1 for r in mine if not r.get("url"))
    no_comment = sum(1 for r in cap["items"] if r.get("action") == "comment" and not r.get("comment"))
    print(f"quality: {no_link} of your people's items without a link, {no_comment} comments without text")

    yours = stats["connection_posts"] + stats["following_posts"] + stats["network_activity"]
    print(json.dumps(stats))
    print(f"{yours} of {stats['total']} items came from your people ({yours / max(stats['total'], 1):.0%}).")
    print(f"{len(data['people'])} people in {data_file}.")


if __name__ == "__main__":
    main(*sys.argv[1:])
