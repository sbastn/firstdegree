// firstdegree feed watcher. The extension adds it to the feed tab that Capture opens,
// in the page's own world so it can read React's data. Records every feed item as it
// renders; read results from window.__fd. When captures come back empty or without
// links, see docs/when-linkedin-changes.md.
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
  // "• Following" stands where the degree would, for people you follow but aren't connected to.
  const DEGREE = /^•\s*(1st|2nd|3rd\+|Following)$/;
  const INLINE_DEGREE = /^(.+?)\s*•\s*(1st|2nd|3rd\+|Following)$/; // "Name • 2nd", as group posts show it
  // The reactions count can name someone instead: "Antonio Elena and 190 others reacted".
  const REACTED = /^.+ and [\d,.]+ others? reacted$/;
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
  // Group posts carry "urn:li:groupPost:<group>-<post>" instead of an activity urn.
  // When none is found, `hints` collects the other urns nearby, to see what a new kind of post uses.
  const URN = /urn:li:(?:activity|ugcPost|share):\d+|urn:li:groupPost:\d+-\d+/g;
  function fiberUrns(li, hints = []) {
    const fk = Object.keys(li).find(k => k.startsWith("__reactFiber")); if (!fk) return [];
    const hits = new Map(); const seen = new Set();
    const scan = (o, d, path, depth) => {
      if (!o || d > 4 || typeof o !== "object" || seen.has(o)) return; seen.add(o);
      for (const k in o) {
        let v; try { v = o[k]; } catch { continue; }
        if (typeof v === "string") {
          if (hints.length < 8) for (const m of v.matchAll(/urn:li:\w+:[\w-]+/g)) if (!hints.includes(m[0]) && hints.length < 8) hints.push(m[0]);
          for (const m of v.matchAll(URN)) {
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

  // The post's own images: anything large in the item. Photos and article covers
  // render ~550px wide; profile photos and logos are 24-48px.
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
    // A video's thumbnail isn't an <img>: it's the <video>'s poster, which the player also
    // shows as a background image on its .vjs-poster cover.
    for (const el of li.querySelectorAll("video, .vjs-poster")) {
      if (el.getBoundingClientRect().width < 200) continue;
      const src = el.poster || getComputedStyle(el).backgroundImage.match(/url\("?([^")]+)"?\)/)?.[1] || "";
      if (!/^https:\/\/[^/]*licdn\.com\//.test(src) || out.some(m => m.src === src)) continue;
      out.push({ src, kind: "video", alt: "" });
    }
    return out;
  }

  // "A and B like this", "A, B and C like this", "A and 3 others like this",
  // "A and 1 other connection like this" name several people; "1 other connection" alone
  // names nobody. Credentials after a comma ("Sayan, PhD") stay with their name.
  function splitNames(s) {
    const head = s.replace(/(?:^|\s+and\s+)[\d,.]+\s+other(?:s|\s+connections?)?$/i, "");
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
    // Group posts start with the group's name, then the author and badge on one line.
    const dIdx = lines.findIndex((l, k) => k >= i && k < i + 6 && DEGREE.test(l));
    const gIdx = dIdx > 0 ? -1 : lines.findIndex((l, k) => k > i && k < i + 6 && INLINE_DEGREE.test(l));
    let hlIdx;
    if (gIdx > 0) {
      const [, name, degree] = lines[gIdx].match(INLINE_DEGREE);
      rec.group = lines[gIdx - 1];
      rec.author = { name, degree };
      hlIdx = gIdx + 1;
    } else {
      rec.author = { name: dIdx > 0 ? lines[dIdx - 1] : lines[i] };
      if (dIdx > 0) rec.author.degree = lines[dIdx].match(DEGREE)[1];
      hlIdx = dIdx > 0 ? dIdx + 1 : i + 1;
    }
    rec.author.headline = lines[hlIdx] && !TIME.test(lines[hlIdx]) ? lines[hlIdx] : "";

    // The post's time ("1w •", "3d • Edited •") sits under the author, after a headline and
    // sometimes badges or a "Visit my website" link, so the gap varies. Search a wider stretch
    // after the author's line, and only take short lines, so post text starting "2h ago…" isn't read as one.
    const from = Math.max(i, dIdx, gIdx);
    const tIdx = lines.findIndex((l, k) => k > from && k < from + 14 && TIME.test(l) && (l.length <= 12 || /•$/.test(l)));
    if (tIdx > 0) { rec.ago = lines[tIdx].match(TIME)[0]; rec.date = ago(lines[tIdx]); }
    // "Join" is the group's button, not the author's, so it says nothing about following them.
    const btn = lines.slice(i, (tIdx > 0 ? tIdx : i + 6) + 2).find(l => l === "Follow" || l === "Connect" || l === "Join");
    if (btn && btn !== "Join") rec.button = btn;

    // Post text: from after the time/button line to the "more"/reactions/actions footer.
    let s = Math.max(tIdx, lines.indexOf(btn, i)) + 1;
    if (s <= 0) s = hlIdx + 1;
    const stop = lines.findIndex((l, k) => k >= s && (l === "… more" || /^[\d,.]+ (reactions?|comments?)$/.test(l) || REACTED.test(l) || l === "Like" || l === "Show translation"));
    rec.text = lines.slice(s, stop > 0 ? stop : s + 8).join("\n").slice(0, 1200);

    // A repost with thoughts has no "reposted" header: it's the reposter's own post, with the
    // original embedded under their text as its author's name, a degree badge, a headline,
    // a time, then its text. Keep the original apart, so its author gets the credit.
    const foot = lines.findIndex((l, k) => k >= s && (/^[\d,.]+ (reactions?|comments?|reposts?)$/.test(l) || REACTED.test(l) || l === "Like"));
    const end = foot > 0 ? foot : lines.length;
    const q = lines.findIndex((l, k) => k >= s && k < end - 1 && DEGREE.test(lines[k + 1]));
    const qt = q < 0 ? -1 : lines.findIndex((l, k) => k > q + 1 && k < Math.min(q + 10, end) && TIME.test(l) && (l.length <= 12 || /•$/.test(l)));
    if (qt > 0) {
      const qstop = lines.findIndex((l, k) => k > qt && k < end && (l === "… more" || l === "Show translation"));
      const name = lines[q];
      rec.quoted = {
        name, degree: lines[q + 1].match(DEGREE)[1],
        headline: q + 2 < qt ? lines[q + 2] : "",
        ago: lines[qt].match(TIME)[0], date: ago(lines[qt]),
        text: lines.slice(qt + 1, qstop > 0 ? qstop : end).join("\n").slice(0, 1200),
        url: linkFor(li, name), avatar: imgFor(li, name),
      };
      rec.text = lines.slice(s, stop > 0 ? Math.min(stop, q) : q).join("\n").slice(0, 1200);
    }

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

    findUrns(li, rec);
    rec.media = mediaFor(li);
    return rec;
  }

  function findUrns(li, rec) {
    const dom = [...li.querySelectorAll('a[href*="/feed/update/urn"]')].map(a => decodeURIComponent(a.href).match(URN)?.[0]).filter(Boolean);
    rec.trusted = dom.length > 0; // a link in the item itself beats guessing from page data
    const hints = [];
    rec.urns = dom.length ? [dom[0]] : fiberUrns(li, hints);
    rec.urnHints = rec.urns.length ? undefined : hints;
  }

  // Which post an item is, for telling whether two items claiming one urn are really two posts.
  // Not the whole key: LinkedIn re-renders some posts with different text (a job card's title
  // shows up twice once it loads), and the same post must not count as two.
  const postId = r => [r.actor?.name || "", r.action, r.author.name, (r.text.split("\n")[0] || "").slice(0, 60)].join("|");
  function claim(r) {
    for (const u of r.urns) { if (!urnOwners.has(u)) urnOwners.set(u, new Set()); urnOwners.get(u).add(postId(r)); }
  }

  function scan() {
    for (const li of document.querySelectorAll('main [role="listitem"]')) {
      if (li.__fdDone && li.__fdLen === li.innerText.length) {
        // Text unchanged, but images may have loaded since: add any new ones.
        const it = items.get(li.__fdKey);
        if (it) for (const m of mediaFor(li)) if (!it.media.some(x => x.src === m.src)) it.media.push(m);
        // React may not have attached the post's data when the item was first read: look again.
        if (it && !it.urns.length) { findUrns(li, it); claim(it); }
        continue;
      }
      let rec; try { rec = parse(li); } catch (e) { continue; }
      if (!rec) continue;
      li.__fdDone = true; li.__fdLen = li.innerText.length;
      const key = (rec.actor?.name || "") + "|" + rec.action + "|" + rec.author.name + "|" + rec.text.slice(0, 80);
      rec.capturedAt = new Date().toISOString();
      claim(rec);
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

  // Saving again after Continue capturing sends the whole session under the first save's
  // time, so the extension replaces that capture instead of counting its items twice.
  function capture() {
    scan();
    window.__fd.capturedAt ||= new Date().toISOString();
    return { capturedAt: window.__fd.capturedAt, started: window.__fd.started, items: finalize() };
  }

  // A button you click when you're done. Your click ends the capture and hands it to
  // the extension (through bridge.js), which merges it and opens the viewer.
  const bar = document.createElement("div");
  bar.id = "fd-bar";
  Object.assign(bar.style, {
    position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: "24px", zIndex: 2147483647,
    display: "flex", gap: "8px", alignItems: "center", whiteSpace: "nowrap",
  });
  const pill = (id, bg) => {
    const b = Object.assign(document.createElement("button"), { type: "button", id });
    Object.assign(b.style, {
      font: "600 15px/1.2 -apple-system, system-ui, sans-serif", color: "#fff", background: bg,
      border: "0", borderRadius: "999px", padding: "14px 20px", cursor: "pointer",
      boxShadow: "0 10px 30px -10px rgba(0,0,0,.45), 0 2px 6px rgba(0,0,0,.15)",
      fontVariantNumeric: "tabular-nums", // counts change every scan; keep the pill from jittering
    });
    return b;
  };
  const btn = pill("fd-done", "#1f5a4f");
  const more = pill("fd-continue", "#1f5a4f");
  more.textContent = "Continue capturing";
  more.hidden = true;
  bar.append(btn, more);
  // Sit over the feed column, not the middle of the window: the feed is off-center
  // next to LinkedIn's side columns.
  const place = () => {
    const li = document.querySelector('main [role="listitem"]');
    const r = li?.getBoundingClientRect();
    bar.style.left = r?.width ? `${r.left + r.width / 2}px` : "50%";
  };
  addEventListener("resize", place);
  // What the click does, in bold, then a lighter status. Built from nodes, not innerHTML,
  // which LinkedIn's Trusted Types policy may block.
  const show = (main, detail = "") => {
    const d = Object.assign(document.createElement("span"), { textContent: detail ? ` · ${detail}` : "" });
    d.style.fontWeight = "400"; d.style.opacity = ".85";
    btn.replaceChildren(main, d);
  };
  // The total moves even when nothing from your network turns up, so you can see it's working.
  const label = () => {
    const f = finalize();
    const mine = f.filter(r => r.actor || ["1st", "Following"].includes(r.author?.degree) || ["1st", "Following"].includes(r.quoted?.degree)).length;
    show("Open 1st degree", `${mine} of ${f.length} from your network`);
  };
  more.addEventListener("click", () => {
    window.__fd.saved = null;
    more.hidden = true;
    btn.style.background = "#1f5a4f"; btn.style.cursor = "pointer";
    label();
  });
  btn.addEventListener("click", () => {
    if (window.__fd.saving || window.__fd.saved) return;
    const cap = capture();
    window.__fd.saving = true; window.__fd.failed = false;
    show("Saving…");
    btn.style.background = "#2b2b2b";
    window.postMessage({ source: "firstdegree", type: "capture", capture: cap }, location.origin);
  });
  addEventListener("message", e => {
    if (e.source !== window || e.data?.source !== "firstdegree" || e.data.type !== "saved") return;
    if (e.data.ok) {
      window.__fd.saving = false;
      window.__fd.saved = { items: e.data.items, at: new Date().toISOString() };
      show("Saved", "open in the next tab");
      btn.style.cursor = "default";
      more.hidden = false;
    } else {
      // Keep everything captured so far: another click tries again.
      window.__fd.saving = false; window.__fd.failed = true;
      show("Couldn’t save", `${e.data.error}. Click to try again.`);
      btn.style.background = "#8a1c1c";
    }
  });
  document.body.appendChild(bar);

  const mo = new MutationObserver(() => { clearTimeout(mo.t); mo.t = setTimeout(scan, 300); });
  mo.observe(document.querySelector("main") || document.body, { childList: true, subtree: true });
  const timer = setInterval(() => { scan(); place(); if (!window.__fd?.saving && !window.__fd?.saved && !window.__fd?.failed) label(); }, 2000);
  scan(); label(); place();
  window.__fd = { items, scan, finalize, capture, stop() { mo.disconnect(); clearInterval(timer); removeEventListener("resize", place); bar.remove(); }, started: new Date().toISOString() };
  return "watching: " + items.size + " items so far";
})();
