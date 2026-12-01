// firstdegree feed watcher. Paste or inject into a linkedin.com/feed tab.
// Records every feed item as it renders; read results from window.__fd.
(() => {
  if (window.__fd) { window.__fd.scan(); return "already running: " + window.__fd.items.size + " items"; }

  const ACTIONS = [
    ["commented", "comment"], ["replied", "comment"],
    ["likes this", "like"], ["like this", "like"], ["loves this", "love"], ["love this", "love"],
    ["celebrates this", "celebrate"], ["celebrate this", "celebrate"],
    ["supports this", "support"], ["support this", "support"],
    ["finds this insightful", "insightful"], ["find this insightful", "insightful"],
    ["finds this funny", "funny"], ["find this funny", "funny"],
    ["reposted this", "repost"], ["reposted", "repost"],
  ];
  const TIME = /^(\d+)\s?(s|m|h|d|w|mo|y)\b/;
  const UNIT = { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5, mo: 2592e6, y: 31536e6 };
  const DEGREE = /^•\s*(1st|2nd|3rd\+)$/;
  const clean = s => s.replace(/\s+/g, " ").trim();
  const bare = s => clean(s).replace(/^[^\p{L}]+/u, "");

  const items = new Map();
  const urnOwners = new Map(); // urn -> keys of the items it showed up in

  function ago(line) {
    const m = line.match(TIME); if (!m) return null;
    return new Date(Date.now() - (+m[1]) * UNIT[m[2]]).toISOString();
  }

  // The post's own urn lives on its reaction button ("...ReactionStateBindingKey.key.value.id").
  // Walk the item's component tree breadth-first and take the shallowest urn, skipping
  // `children` (which pulls in unrelated, page-wide data and caused wrong links).
  function fiberUrns(li) {
    const fk = Object.keys(li).find(k => k.startsWith("__reactFiber")); if (!fk) return [];
    const hits = new Map(); const seen = new Set();
    const scan = (o, d, path, depth) => {
      if (!o || d > 4 || typeof o !== "object" || seen.has(o)) return; seen.add(o);
      for (const k in o) {
        let v; try { v = o[k]; } catch { continue; }
        if (typeof v === "string") {
          for (const m of v.matchAll(/urn:li:(activity|ugcPost|share):\d+/g)) {
            const score = depth - (/ReactionStateBindingKey/.test(path) ? 100 : 0);
            if (!hits.has(m[0]) || hits.get(m[0]) > score) hits.set(m[0], score);
          }
        } else if (v && typeof v === "object" && !["_owner", "return", "stateNode", "_debugOwner", "children"].includes(k)) scan(v, d + 1, path + "." + k, depth);
      }
    };
    const queue = [[li[fk].child, 0]]; let steps = 0;
    while (queue.length && steps < 3000) {
      const [n, depth] = queue.shift(); steps++; if (!n) continue;
      scan(n.memoizedProps, 0, "", depth);
      if (n.child) queue.push([n.child, depth + 1]);
      if (n.sibling) queue.push([n.sibling, depth]);
    }
    return [...hits.entries()].sort((a, b) => a[1] - b[1]).map(([u]) => u).slice(0, 1);
  }

  function linkFor(li, name) {
    if (!name) return "";
    for (const a of li.querySelectorAll('a[href*="/in/"], a[href*="/company/"]')) {
      const t = clean(a.innerText || a.getAttribute("aria-label") || "");
      if (t && (t.includes(name) || name.includes(t))) return a.href.split("?")[0];
    }
    return "";
  }

  // Profile photo for a name: an <img> whose alt, or whose link's label, names them.
  function imgFor(li, name) {
    if (!name) return "";
    const who = bare(name);
    for (const img of li.querySelectorAll("img")) {
      const label = bare(img.alt || "") + " " + bare(img.closest("a")?.getAttribute("aria-label") || "");
      if (label.includes(who) && /licdn\.com/.test(img.src) && !/company-logo/.test(img.src)) return img.src;
    }
    return "";
  }

  // The post's own images: anything large in the item. Photos, article covers and
  // video thumbnails render ~550px wide; profile photos and logos are 24-48px.
  // Images load lazily, so this runs again after the item's text stops changing.
  function mediaFor(li) {
    const out = [];
    for (const img of li.querySelectorAll("img")) {
      const src = img.currentSrc || img.src || "";
      if (!/^https:\/\/[^/]*licdn\.com\//.test(src) || /profile-displayphoto|company-logo/.test(src)) continue;
      if (img.getBoundingClientRect().width < 200) continue;
      const kind = img.closest("[data-vjs-player], .video-js") || /\/playlist\/|thumbnail/.test(src) || li.querySelector("video") ? "video" : "image";
      if (!out.some(m => m.src === src)) out.push({ src, kind, alt: img.alt && img.alt !== "View image" ? img.alt : "" });
    }
    return out;
  }

  // "A and B like this", "A, B and C like this", "A and 3 others like this" name several
  // people. Credentials after a comma ("Sayan, PhD") stay with their name.
  function splitNames(s) {
    const head = s.replace(/\s+and\s+\d+\s+others?$/i, "");
    const parts = head.split(/,\s+|\s+and\s+/).map(clean).filter(Boolean);
    const out = [];
    for (const part of parts) {
      if (out.length && /^(PhD|MBA|CFA|PMP|MD|Jr\.?|Sr\.?|[A-Z]{2,6})$/.test(part)) out[out.length - 1] += ", " + part;
      else out.push(part);
    }
    return out;
  }

  function parse(li) {
    const lines = li.innerText.split("\n").map(clean).filter(Boolean);
    if (lines[0] !== "Feed post") return null;
    const rec = { lines: lines.length };
    const head = lines.slice(1, 12);

    // Header: social action by someone in your network, or a label.
    let i = 1;
    const h = lines[1] || "";
    const act = ACTIONS.find(([p]) => h.endsWith(" " + p) || h.includes(" " + p));
    if (act) {
      rec.actor = { name: clean(h.slice(0, h.indexOf(" " + act[0])).replace(/^\W+/u, "")) };
      rec.action = act[1];
      i = 2;
    } else if (/^(Suggested|Recommended for you|Popular)/i.test(h)) {
      rec.label = "suggested"; i = 2;
    }
    if (head.includes("Promoted")) rec.label = "promoted";

    // Author: the line before the degree badge, or the first line for pages.
    const dIdx = lines.findIndex((l, k) => k >= i && k < i + 6 && DEGREE.test(l));
    rec.author = { name: dIdx > 0 ? lines[dIdx - 1] : lines[i] };
    if (dIdx > 0) rec.author.degree = lines[dIdx].match(DEGREE)[1];
    const hlIdx = dIdx > 0 ? dIdx + 1 : i + 1;
    rec.author.headline = lines[hlIdx] && !TIME.test(lines[hlIdx]) ? lines[hlIdx] : "";

    const tIdx = lines.findIndex((l, k) => k > i && k < i + 9 && TIME.test(l));
    if (tIdx > 0) { rec.ago = lines[tIdx].match(TIME)[0]; rec.date = ago(lines[tIdx]); }
    const btn = lines.slice(i, (tIdx > 0 ? tIdx : i + 6) + 2).find(l => l === "Follow" || l === "Connect");
    if (btn) rec.button = btn;

    // Post text: from after the time/button line to the "more"/reactions/actions footer.
    let s = Math.max(tIdx, lines.indexOf(btn, i)) + 1;
    if (s <= 0) s = hlIdx + 1;
    const stop = lines.findIndex((l, k) => k >= s && (l === "… more" || /^[\d,.]+ (reactions?|comments?)$/.test(l) || l === "Like" || l === "Show translation"));
    rec.text = lines.slice(s, stop > 0 ? stop : s + 8).join("\n").slice(0, 1200);

    // The actor's own comment, shown under the post.
    if (rec.action === "comment") {
      // Under the post: "<name> …badges", "<name>", "• 1st", headline, "1w", comment text.
      // Names can carry emoji, "Verified Profile", "Author", or pronouns, so match loosely.
      const send = lines.lastIndexOf("Send");
      const who = bare(rec.actor.name);
      const j = lines.findIndex((l, k) => k > send && bare(l).startsWith(who));
      if (j > 0) {
        const d = lines.slice(j, j + 4).find(l => DEGREE.test(l));
        if (d) rec.actor.degree = d.match(DEGREE)[1];
        const stamp = l => l.replace(/^\(edited\)\s*/i, ""); // edited comments read "(edited) 5d"
        const tt = lines.findIndex((l, k) => k > j && k < j + 9 && TIME.test(stamp(l)) && stamp(l).length <= 12);
        if (tt > 0) {
          rec.commentDate = ago(stamp(lines[tt]));
          const text = lines.slice(tt + 1).find(l => !/^(Edited|Author|•|Like|Reply|\d+ (reactions?|replies|reply))$/.test(l));
          if (text && !/^[\d,.]+ reactions?$/.test(text)) rec.comment = text;
        }
      }
    }

    rec.author.url = linkFor(li, rec.author.name);
    rec.author.avatar = imgFor(li, rec.author.name);
    if (rec.actor) {
      rec.actors = splitNames(rec.actor.name).map(name => ({ name, url: linkFor(li, name), avatar: imgFor(li, name) }));
      Object.assign(rec.actor, rec.actors[0]);
      if (rec.actors.length > 1) rec.actor.name = rec.actors.map(a => a.name).join(" and ");
    }

    const dom = [...li.querySelectorAll('a[href*="/feed/update/urn:li:"]')].map(a => a.href.match(/urn:li:\w+:\d+/)?.[0]).filter(Boolean);
    rec.trusted = dom.length > 0; // a link in the item itself beats guessing from page data
    rec.urns = dom.length ? [dom[0]] : fiberUrns(li);
    rec.media = mediaFor(li);
    return rec;
  }

  function scan() {
    for (const li of document.querySelectorAll('main [role="listitem"]')) {
      if (li.__fdDone && li.__fdLen === li.innerText.length) {
        // Text unchanged, but images may have loaded since: add any new ones.
        const it = items.get(li.__fdKey);
        if (it) for (const m of mediaFor(li)) if (!it.media.some(x => x.src === m.src)) it.media.push(m);
        continue;
      }
      let rec; try { rec = parse(li); } catch (e) { continue; }
      if (!rec) continue;
      li.__fdDone = true; li.__fdLen = li.innerText.length;
      const key = (rec.actor?.name || "") + "|" + rec.action + "|" + rec.author.name + "|" + rec.text.slice(0, 80);
      rec.capturedAt = new Date().toISOString();
      for (const u of rec.urns) { if (!urnOwners.has(u)) urnOwners.set(u, new Set()); urnOwners.get(u).add(key); }
      const prev = items.get(key);
      if (prev?.media) for (const m of prev.media) if (!rec.media.some(x => x.src === m.src)) rec.media.push(m);
      items.set(key, { ...(prev || {}), ...rec, key });
      li.__fdKey = key;
    }
  }

  function finalize() {
    return [...items.values()].map(r => {
      // An urn claimed by two different items belongs to neither: leave the link empty.
      const urn = r.urns.find(u => r.trusted || urnOwners.get(u)?.size === 1) || "";
      return { ...r, url: urn ? `https://www.linkedin.com/feed/update/${urn}/` : "", linkSource: urn ? (r.trusted ? "dom" : "reaction-button") : "", urns: undefined };
    });
  }

  function download(name) {
    scan();
    const out = finalize();
    const blob = new Blob([JSON.stringify({ capturedAt: new Date().toISOString(), started: window.__fd.started, items: out })], { type: "application/json" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    return { items: out.length, withLinks: out.filter(r => r.url).length };
  }

  // A button you click when you're done. Your click starts the download, so it
  // saves straight to Downloads without anyone else approving it.
  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "fd-done";
  Object.assign(btn.style, {
    position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: "24px", zIndex: 2147483647,
    font: "600 15px/1.2 -apple-system, system-ui, sans-serif", color: "#fff", background: "#1f5a4f",
    border: "0", borderRadius: "999px", padding: "14px 20px", cursor: "pointer",
    boxShadow: "0 10px 30px -10px rgba(0,0,0,.45), 0 2px 6px rgba(0,0,0,.15)",
  });
  const label = () => {
    const f = finalize();
    const mine = f.filter(r => r.actor || r.author?.degree === "1st").length;
    btn.textContent = `Done doomscrolling · ${f.length} items, ${mine} from your people`;
  };
  btn.addEventListener("click", () => {
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    const res = download(`firstdegree-capture-${stamp}.json`);
    window.__fd.saved = { ...res, at: new Date().toISOString() };
    btn.textContent = `Saved ${res.items} items. Claude picks it up from here.`;
    btn.style.background = "#2b2b2b";
  });
  document.body.appendChild(btn);

  const mo = new MutationObserver(() => { clearTimeout(mo.t); mo.t = setTimeout(scan, 300); });
  mo.observe(document.querySelector("main") || document.body, { childList: true, subtree: true });
  const timer = setInterval(() => { scan(); if (!window.__fd?.saved) label(); }, 2000);
  scan(); label();
  window.__fd = { items, scan, finalize, download, stop() { mo.disconnect(); clearInterval(timer); btn.remove(); }, started: new Date().toISOString() };
  return "watching: " + items.size + " items so far";
})();
