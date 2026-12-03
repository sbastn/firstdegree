// The viewer. In the extension it reads the network from the extension's store
// (local.js); served from a folder, it reads data.json.
const EXT = !!globalThis.chrome?.runtime?.id;
{
  const VIEWS = [["type", "By type"], ["timeline", "Timeline"], ["stats", "Stats"]];
  const REACT = { like: "liked", celebrate: "celebrated", insightful: "found insightful", support: "supported", love: "loved", funny: "found funny", repost: "reposted" };
  const ARROW = '<svg class="go" viewBox="0 0 26 26" aria-hidden="true"><path d="M3 23 23 3M9 3h14v14"/></svg>';
  const state = { data: null, people: new Map(), items: [], view: "type", q: "", words: [] };

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initials = n => n.split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();
  const avatar = p => p.avatar
    ? `<img class="avatar" src="${esc(p.avatar)}" alt="" loading="lazy">`
    : `<span class="avatar" aria-hidden="true">${esc(initials(p.name))}</span>`;
  function ago(t) {
    const m = Math.round((Date.now() - t) / 6e4);
    if (m < 60) return `${Math.max(m, 1)}m`;
    const h = Math.round(m / 60); if (h < 24) return `${h}h`;
    const d = Math.round(h / 24); if (d < 14) return `${d}d`;
    if (d < 60) return `${Math.round(d / 7)}w`;
    return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  // Capture times stored before merge VERSION 4 lost their "Z" ("2026-12-03T09:40"); they are UTC.
  const parse = s => new Date(/T\d\d:\d\d$/.test(s) ? s + "Z" : s);
  // LinkedIn doesn't show when someone reacted, so a reaction shows no time of its own;
  // its line says how old the post is instead.
  const timeHTML = it => it.type === "reaction" ? ""
    : `<time class="time" datetime="${new Date(it.t).toISOString()}" title="${esc(new Date(it.t).toLocaleString())}">${ago(it.t)}</time>`;
  // "2 weeks ago", or "Oct 3" after two months.
  function agoLong(t) {
    const n = (v, u) => `${v} ${u}${v === 1 ? "" : "s"} ago`;
    const m = Math.round((Date.now() - t) / 6e4);
    if (m < 60) return n(Math.max(m, 1), "minute");
    const h = Math.round(m / 60); if (h < 24) return n(h, "hour");
    const d = Math.round(h / 24); if (d < 14) return n(d, "day");
    if (d < 60) return n(Math.round(d / 7), "week");
    return `${new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  }
  const postAge = it => it.pt
    ? ` from <time datetime="${new Date(it.pt).toISOString()}" title="${esc(new Date(it.pt).toLocaleString())}">${agoLong(it.pt)}</time>` : "";
  function action(it) {
    // A repost with thoughts: the reposter's post names the original's author, and the
    // original, filed under its author, names who reposted it.
    if (it.type === "post") return it.reposted ? `reposted ${hl(it.reposted)}’s post` : it.via ? `seen in ${hl(it.via)}’s repost` : "posted";
    const where = it.group ? ` in ${hl(it.group)}` : "";
    if (it.type === "reaction") return `${REACT[it.kind] || "reacted to"} ${hl(it.onPostBy)}’s post${postAge(it)}${where}`;
    return `commented on ${hl(it.onPostBy)}’s post${where}`;
  }
  // The post's first image, saved locally at ingest (LinkedIn's own links expire).
  function mediaHTML(it) {
    const ms = (it.media || []).filter(m => m.file);
    if (!ms.length) return "";
    const m = ms[0];
    return `<figure class="media${m.kind === "video" ? " is-video" : ""}"><img src="${esc(m.file)}" alt="${esc(m.alt)}" loading="lazy">${ms.length > 1 ? `<span class="more">+${ms.length - 1}</span>` : ""}</figure>`;
  }
  const textOf = it => it.type === "post" ? it.text : it.type === "comment" ? (it.text || it.snippet) : it.snippet;

  // ---------- search ----------
  // Fold case and accents one character at a time, so positions in the folded
  // text line up with the original and matches can be highlighted in place.
  function fold(s) {
    let o = "";
    for (let i = 0; i < s.length; i++) {
      const f = s[i].normalize("NFD")[0].toLowerCase();
      o += f.length === 1 ? f : s[i];
    }
    return o;
  }
  const matches = it => state.words.every(w => it.hay.includes(w));
  const visible = () => state.words.length ? state.items.filter(matches) : state.items;
  // Escape text and wrap every matched word in <mark>.
  function hl(text) {
    text = String(text ?? "");
    if (!state.words.length) return esc(text);
    const f = fold(text), spans = [];
    for (const w of state.words) for (let i = f.indexOf(w); i >= 0; i = f.indexOf(w, i + 1)) spans.push([i, i + w.length]);
    if (!spans.length) return esc(text);
    spans.sort((a, b) => a[0] - b[0]);
    // Matches separated only by spaces become one mark: the clamped text box drops
    // a space that sits alone between two marks, so "design system" read "designsystem".
    for (let i = spans.length - 1; i > 0; i--) {
      const [prev, cur] = [spans[i - 1], spans[i]];
      if (cur[0] >= prev[1] && !text.slice(prev[1], cur[0]).trim()) { prev[1] = Math.max(prev[1], cur[1]); spans.splice(i, 1); }
    }
    let out = "", at = 0;
    for (const [a, b] of spans) {
      if (b <= at) continue;
      const from = Math.max(a, at);
      out += esc(text.slice(at, from)) + "<mark>" + esc(text.slice(from, b)) + "</mark>";
      at = b;
    }
    return out + esc(text.slice(at));
  }
  function setQuery(q) {
    state.q = q;
    state.words = fold(q.trim()).split(/\s+/).filter(Boolean);
  }
  // Every link keeps the search, so switching views doesn't lose it.
  function hashFor(view) {
    const ps = new URLSearchParams();
    if (state.q.trim()) ps.set("q", state.q.trim());
    const qs = ps.toString();
    return "#" + view + (qs ? "?" + qs : "");
  }
  const noMatch = what => `<p class="empty">No ${what} match “${esc(state.q.trim())}”. <a href="${hashFor(state.view).replace(/[?&]q=[^&]*/, "")}" data-clear>Clear search</a></p>`;

  // ---------- data ----------
  function ingest(data) {
    state.data = data;
    state.people = new Map(data.people.map(p => [p.id, p]));
    const runs = data.runs || [];
    const latest = runs.length > 1 && data.capturedAt ? parse(data.capturedAt).getTime() : null;
    const items = [];
    for (const p of data.people) {
      for (const x of p.posts || []) items.push({ type: "post", person: p.id, ...x });
      for (const x of p.comments || []) items.push({ type: "comment", person: p.id, ...x });
      for (const x of p.reactions || []) items.push({ type: "reaction", person: p.id, ...x });
    }
    for (const it of items) {
      // Posts and comments carry their own date. LinkedIn never shows when someone reacted,
      // so a reaction sits at its post's date (ADR 0006).
      it.pt = it.postDate ? parse(it.postDate).getTime() : 0;
      it.t = it.type === "reaction" && it.pt ? it.pt : parse(it.date).getTime();
      // New: first seen in the latest capture. Not marked on a first capture, where everything would be.
      it.fresh = latest !== null && parse(it.firstSeen).getTime() === latest;
      const p = state.people.get(it.person);
      it.hay = fold([p.name, p.headline, textOf(it), it.onPostBy, it.reposted, it.via, it.group].filter(Boolean).join("\n"));
    }
    items.sort((a, b) => b.t - a.t || b.pt - a.pt);
    state.items = items;
    render();
  }
  let local; // the extension's data module, when running inside it
  async function load() {
    if (EXT) {
      local = await import("./local.js");
      return local.start({ show: ingest, empty: showEmpty, status: setStatus });
    }
    try { const r = await fetch("data.json", { cache: "no-store" }); if (r.ok) return ingest(await r.json()); } catch {}
    showEmpty();
  }
  function showEmpty() {
    document.getElementById("main").innerHTML = EXT
      ? `<p class="empty">No captures yet. Click <b>1st degree</b> in Chrome’s toolbar, then <b>Capture</b>.</p>${backupHTML(false)}`
      : `<p class="empty">No data yet. Install the extension in extension/ and capture your feed.</p>`;
  }
  // The status line says what the last capture brought in. It steps aside once you
  // move on (scroll, switch views, open a post) and stays away until the next capture.
  let quiet = false, rendered = 0;
  function setStatus(text, { reset = false, force = false } = {}) {
    if (reset) quiet = false;
    if (quiet && !force) return;
    const el = document.getElementById("status");
    el.textContent = text; el.hidden = !text;
  }
  function moveOn() {
    quiet = true;
    document.getElementById("status").hidden = true;
  }
  // Re-rendering resets scroll positions, which fires scroll events nobody made.
  addEventListener("scroll", () => { if (performance.now() - rendered > 300) moveOn(); }, { capture: true, passive: true });
  addEventListener("hashchange", moveOn);
  document.addEventListener("click", e => { if (e.target.closest("a.item")) moveOn(); });

  // Hovering a bar segment or its key entry picks out the pair and dims the rest.
  document.addEventListener("pointerover", e => {
    const el = e.target.closest(".share [data-pick]"), box = e.target.closest(".share");
    if (!box) return;
    if (!el && e.target.closest(".share-bar, .share .key")) return; // the gaps between entries keep the pick
    const picked = new Set(el ? el.dataset.pick.split(" ") : []);
    box.querySelectorAll(".share-bar i, .key li").forEach(x => x.classList.toggle("on", picked.has(x.dataset.pick)));
    box.classList.toggle("picking", picked.size > 0);
  });
  document.addEventListener("pointerout", e => {
    const box = e.target.closest(".share");
    if (box && !box.contains(e.relatedTarget)) box.classList.remove("picking");
  });

  // ---------- backup (extension only) ----------
  // The network lives in the browser profile, so removing the extension deletes it.
  const backupHTML = (hasData = true) => `<section class="backup" aria-labelledby="h-backup"><h2 id="h-backup">Backup</h2>
    <p>Your network is stored in this browser. Removing the extension deletes it, so export a backup now and then.</p>
    <p class="actions">${hasData ? `<button type="button" id="export">Export backup</button>` : ""}<button type="button" id="import">Import backup</button>
    <input type="file" id="import-file" accept=".json,application/json" hidden></p></section>`;
  document.addEventListener("click", async e => {
    if (!local) return;
    if (e.target.closest("#export")) {
      setStatus("Preparing the backup…", { force: true });
      try { await local.exportBackup(); setStatus("", { force: true }); } catch (err) { setStatus(`Couldn’t export: ${err.message}`, { force: true }); }
    }
    if (e.target.closest("#import")) document.getElementById("import-file").click();
  });
  document.addEventListener("change", async e => {
    if (!local || e.target.id !== "import-file" || !e.target.files[0]) return;
    setStatus("Importing…", { force: true });
    try { if (await local.importBackup(e.target.files[0])) location.reload(); else setStatus("", { force: true }); }
    catch (err) { setStatus(err.message, { force: true }); }
    e.target.value = "";
  });

  // ---------- routing ----------
  function readHash() {
    const [view, rest] = location.hash.slice(1).split("?");
    state.view = VIEWS.some(([id]) => id === view) ? view : "type";
    const ps = new URLSearchParams(rest || "");
    setQuery(ps.get("q") || "");
    if (input.value !== state.q) input.value = state.q;
  }
  addEventListener("hashchange", () => { readHash(); render(); });
  const input = document.getElementById("q");
  input.addEventListener("input", () => {
    setQuery(input.value);
    history.replaceState(null, "", hashFor(state.view));
    render();
  });
  input.addEventListener("keydown", e => { if (e.key === "Escape" && input.value) { input.value = ""; input.dispatchEvent(new Event("input")); } });
  // "/" jumps to search from anywhere, as on most sites with one.
  addEventListener("keydown", e => {
    if (e.key === "/" && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName) && state.view !== "stats") { e.preventDefault(); input.focus(); }
  });
  document.addEventListener("click", e => {
    if (e.target.closest("[data-clear], #clear")) { e.preventDefault(); input.value = ""; input.dispatchEvent(new Event("input")); input.focus(); }
  });

  // ---------- an item ----------
  const NEW = `<span class="new" title="First seen in your latest capture">new</span>`;
  function itemHTML(it) {
    const p = state.people.get(it.person);
    const head = `<p class="head"><span class="name">${hl(p.name)}</span>${timeHTML(it)}${it.fresh ? NEW : ""}</p>${it.type === "post" && !it.reposted && !it.via ? "" : `<p class="act">${action(it)}</p>`}`;
    const body = `${avatar(p)}<div>${head}<p class="text">${hl(textOf(it))}</p>${mediaHTML(it)}</div>`;
    return it.url
      ? `<li><a class="item" href="${esc(it.url)}" target="_blank" rel="noopener">${body}${ARROW}<span hidden> (opens LinkedIn)</span></a></li>`
      : `<li><div class="item">${body}</div></li>`;
  }

  // ---------- views ----------
  function viewType() {
    const col = (type, label) => {
      const list = visible().filter(it => it.type === type);
      const none = state.words.length ? `<p class="none">No ${label.toLowerCase()} match.</p>` : `<p class="none">None yet.</p>`;
      return `<section class="col" aria-labelledby="h-${type}"><h2 id="h-${type}">${label}</h2>
        ${list.length ? `<ul>${list.map(it => itemHTML(it)).join("")}</ul>` : none}</section>`;
    };
    if (state.words.length && !visible().length) return noMatch("posts, comments or reactions");
    return `<div class="cols">${col("post", "Posts")}${col("comment", "Comments")}${col("reaction", "Reactions")}</div>`;
  }

  const viewTimeline = () => visible().length ? `<ul>${visible().map(it => itemHTML(it)).join("")}</ul>` : noMatch("posts, comments or reactions");

  // Whole percentages that add up to 100. Largest remainders take the last points,
  // and a category that's there gets at least 1%, so it never reads as zero.
  function percents(counts) {
    const total = counts.reduce((a, b) => a + b, 0);
    const exact = counts.map(n => n / total * 100);
    const out = exact.map((x, i) => counts[i] ? Math.max(1, Math.floor(x)) : 0);
    const order = exact.map((x, i) => i).filter(i => counts[i]).sort((a, b) => (exact[b] - out[b]) - (exact[a] - out[a]));
    for (let left = 100 - out.reduce((a, b) => a + b, 0), j = 0; left > 0; left--, j++) out[order[j % order.length]]++;
    while (out.reduce((a, b) => a + b, 0) > 100) out[out.indexOf(Math.max(...out))]--;
    return out;
  }

  function viewStats() {
    const d = state.data, runs = d.runs || [];
    const sum = k => runs.reduce((n, r) => n + (r[k] || 0), 0);
    const total = sum("total");
    // Each feed item lands in one of these. The first is what the viewer keeps.
    const cats = [
      ["Your network", sum("connection_posts") + sum("following_posts") + sum("network_activity"), "var(--ink)"],
      ["Promoted", sum("promoted"), "var(--cut-1)"],
      ["Outside your network", sum("outside"), "var(--cut-2)"],
      // Suggested posts, company pages and LinkedIn's own prompts share a shade: one entry.
      ["Other", sum("suggested") + sum("pages") + sum("prompts"), "var(--cut-3)"],
    ].filter(([, n], i) => n || i === 0);
    const otherKinds = [["suggested", "suggested"], ["pages", "company pages"], ["prompts", "LinkedIn prompts"]]
      .filter(([k]) => sum(k)).map(([, l]) => l).join(", ");
    const when = s => parse(s).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

    const c = { post: 0, comment: 0, reaction: 0 }; for (const it of state.items) c[it.type]++;
    const ppl = d.people || [], conn = ppl.filter(p => p.relation === "connection").length;
    const kept = `<section aria-labelledby="h-kept"><h2 id="h-kept">Seen from your network</h2><ul class="kept">
      <li><b>${ppl.length}</b><span>people who showed up: ${conn} connections, ${ppl.length - conn} you follow</span></li>
      <li><b>${c.post}</b><span>posts</span></li>
      <li><b>${c.comment}</b><span>comments</span></li>
      <li><b>${c.reaction}</b><span>reactions</span></li>
      <li><b>${ppl.filter(p => p.avatar).length}</b><span>profile photos saved</span></li></ul></section>`;

    if (!total) return `<div class="stats"><p class="lede">${d.synthetic ? "This is sample data, so there are no captures to count yet." : "No captures yet."}<span>Each capture records what the feed showed and what was filtered out.</span></p>${kept}${EXT ? backupHTML() : ""}</div>`;

    // The bar and the key use the same percentages, so a segment always matches its number.
    const shares = percents(cats.map(([, n]) => n));
    const share = `<section class="share" aria-labelledby="h-feed"><h2 id="h-feed">Every item captured</h2>
      <div class="share-bar" role="img" aria-label="${cats.map(([l, n], i) => `${l}: ${shares[i]}%, ${n} items`).join("; ")}">${cats.map(([, , col], i) => `<i data-pick="${i}" style="--c:${col};flex-grow:${shares[i]}"></i>`).join("")}</div>
      <p class="share-note">${total.toLocaleString()} feed items, across ${runs.length} ${runs.length === 1 ? "capture" : "captures"}.</p>
      <div class="key">${[[0], cats.slice(1).map((_, i) => i + 1)].map((ix, g) => ix.length ? `<div class="key-group" style="--span:${ix.length}">
        <p class="key-head" data-pick="${ix.join(" ")}">${g ? `Filtered out · ${100 - shares[0]}%` : "Kept"}</p>
        <ul>${ix.map(i => { const [l, n, col] = cats[i]; return `<li data-pick="${i}" style="--c:${col}"><b>${shares[i]}%</b>${esc(l)}<br><span>${n.toLocaleString()} ${n === 1 ? "item" : "items"}${l === "Other" ? ` · ${otherKinds}` : ""}</span></li>`; }).join("")}</ul></div>` : "").join("")}</div></section>`;

    const row = r => {
      const y = r.connection_posts + r.following_posts + r.network_activity, s = r.total ? Math.round(y / r.total * 100) : 0;
      return `<tr><td>${when(r.capturedAt)}</td><td>${r.total}</td><td>${y}</td><td>${r.promoted}</td><td>${r.outside}</td>
        <td>${r.suggested + r.pages + r.prompts}</td><td><span class="mini" aria-hidden="true"><i style="width:${s}%"></i></span>${s}%</td></tr>`;
    };
    const table = `<section aria-labelledby="h-runs"><h2 id="h-runs">Captures</h2><div class="table-wrap"><table>
      <thead><tr><th>Captured</th><th>Feed items</th><th>Your network</th><th>Promoted</th><th>Outside</th><th>Other</th><th>Kept</th></tr></thead>
      <tbody>${[...runs].reverse().map(row).join("")}</tbody></table></div></section>`;

    return `<div class="stats"><div class="top">${kept}${share}</div>${table}${EXT ? backupHTML() : ""}</div>`;
  }

  function render() {
    if (!state.data) return;
    document.getElementById("nav").innerHTML = VIEWS.map(([id, label]) =>
      `<a href="${hashFor(id)}"${state.view === id ? ' aria-current="page"' : ""}>${label}</a>`).join("");
    const main = document.getElementById("main");
    main.className = "v-" + state.view + (state.words.length ? " searching" : "");
    // Stats counts the whole capture, so search doesn't apply there.
    document.querySelector(".search").classList.toggle("off", state.view === "stats");
    const n = visible().length;
    document.getElementById("clear").hidden = !state.q;
    document.getElementById("count").textContent = state.words.length && state.view !== "stats" ? `${n} result${n === 1 ? "" : "s"}` : "";
    rendered = performance.now();
    main.innerHTML = ({ type: viewType, timeline: viewTimeline, stats: viewStats })[state.view]();
  }

  readHash();
  load();
}
