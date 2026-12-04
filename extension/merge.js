// Merge a watcher capture into the accumulated data.
//
// Sorts each feed item into: your people's posts, their reactions and comments,
// or noise (promoted, suggested, outside your network, pages, LinkedIn prompts).
// The data accumulates across captures; items are de-duplicated.

// Python-style string helpers: slices and lengths count code points, not UTF-16
// units, so an emoji near a cut doesn't change a de-duplication key.
const cp = s => [...(s ?? "")];
const cut = (s, n) => cp(s).slice(0, n).join("");

export function slug(name, url) {
  const m = (url || "").match(/\/in\/([^/]+)\/?/);
  if (m) return m[1].toLowerCase();
  const s = name.normalize("NFKD").replace(/[^\x00-\x7F]/g, "").toLowerCase();
  return s.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

// "A and B", "A, B and C", "A and 3 others", "A and 1 other connection" -> the named people.
// A header that is only a count ("1 other connection") names nobody. Keeps "Sayan, PhD" together.
const OTHERS = /(?:^|\s+and\s+)[\d,.]+\s+other(?:s|\s+connections?)?$/i;
export function splitNames(s) {
  const head = (s || "").replace(OTHERS, "");
  const out = [];
  for (const part of head.split(/,\s+|\s+and\s+/).map(x => x.trim()).filter(Boolean)) {
    if (out.length && /^(?:PhD|MBA|CFA|PMP|MD|Jr\.?|Sr\.?|[A-Z]{2,6})$/.test(part)) out[out.length - 1] += ", " + part;
    else out.push(part);
  }
  return out;
}

function firstLine(text, n = 140) {
  const line = (text || "").split("\n").find(l => l.trim() && l.trim() !== "Promoted") || "";
  return cp(line).length <= n ? line : cut(line, n - 1).trimEnd() + "…";
}

// Bump when the merge changes how items are sorted: stored networks are rebuilt from their raw captures.
// 2: "• Following" counts as someone you follow.
// 3: group posts are filed under their author, not the group.
// 4: capture times keep their "Z", so they read as UTC rather than local time.
// 5: posts without a time on the page take it from their link.
// 6: a repost with thoughts credits the original's author, not only the reposter.
// 7: the "Name and 190 others reacted" footer isn't post text, and a post re-rendered with
//    different text keeps its link.
// 8: "and 1 other connection" in a header is a count, not a person.
export const VERSION = 8;

// A post's id holds when it was created: its top bits are milliseconds since 1970.
// Boosted posts show "Promoted by …" where the time ("1w") would be, so this is their only date.
function linkTime(url) {
  const id = (url || "").match(/urn:li:(?:activity|ugcPost|share):(\d+)/)?.[1];
  if (!id) return null;
  const t = Number(BigInt(id) >> 22n);
  return t > Date.UTC(2010, 0) && t < Date.now() + 864e5 ? new Date(t).toISOString() : null;
}

const FOLLOWING = /^•\s*Following$/;
const DEGREE = /^•\s*(1st|2nd|3rd\+|Following)$/;
const TIME = /^(\d+)\s?(s|m|h|d|w|mo|y)\b/;
const UNIT = { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5, mo: 2592e6, y: 31536e6 };

// Watchers before VERSION 6 kept the post a repost with thoughts embeds inside the
// reposter's text: "Name", "• 1st", headline, "6d • Edited •", then the original's text.
// Split it off, dating it from the capture as the watcher would have.
function splitQuoted(text, capturedAt) {
  const lines = (text || "").split("\n");
  const q = lines.findIndex((l, k) => k < lines.length - 1 && DEGREE.test(lines[k + 1]));
  const qt = q < 0 ? -1 : lines.findIndex((l, k) => k > q + 1 && k < q + 10 && TIME.test(l) && (l.length <= 12 || /•$/.test(l)));
  if (qt < 0) return null;
  const [ago, n, u] = lines[qt].match(TIME);
  return {
    text: lines.slice(0, q).join("\n"),
    quoted: { name: lines[q], degree: lines[q + 1].match(DEGREE)[1], headline: q + 2 < qt ? lines[q + 2] : "", ago,
      date: new Date(new Date(capturedAt).getTime() - n * UNIT[u]).toISOString(),
      text: lines.slice(qt + 1).join("\n") },
  };
}
const REACTED = /^.+ and [\d,.]+ others? reacted$/;
const RELATION = { "1st": "connection", Following: "following" };
const qkey = x => cut(x.text, 60) || x.url;
const INLINE_DEGREE = /^(.+?)\s*•\s*(1st|2nd|3rd\+|Following)$/;

const byDateDesc = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
const byKey = k => (a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0);

/**
 * @param data    the accumulated data, or null for a first capture (not modified)
 * @param cap     a watcher capture: { capturedAt, items }
 * @param me      your name(s) as LinkedIn shows them: your own activity stays out
 * @returns { data, stats, notes }
 */
export function merge(data, cap, me) {
  const SELF = new Set((Array.isArray(me) ? me : [me]).map(n => (n || "").trim().toLowerCase()).filter(Boolean));
  if (!SELF.size) throw new Error("Set your name first, so your own activity doesn't count as a connection's.");
  data = data ? structuredClone(data) : { people: [], runs: [] };
  // To the minute, so saving the same session again replaces its run. Keep the "Z":
  // without it, the time reads as local and every capture-dated item shifts by the UTC offset.
  const capturedAt = cap.capturedAt.slice(0, 16) + "Z";
  const notes = [];
  const people = new Map(data.people.map(p => [p.id, p]));
  const items = structuredClone(cap.items);

  function person(name, url, relation, headline = "", avatar = "") {
    const id = slug(name, url);
    if (!people.has(id)) people.set(id, { id, name, headline, relation, profileUrl: url || "", posts: [], reactions: [], comments: [] });
    const p = people.get(id);
    if (headline && !p.headline) p.headline = headline;
    if (relation === "connection") p.relation = "connection"; // a confirmed 1st-degree badge wins
    if (url && !p.profileUrl) p.profileUrl = url;
    if (avatar) p.avatarUrl = avatar; // newest wins: LinkedIn image URLs expire
    return p;
  }

  // The original post inside a repost with thoughts, filed under its author when they're
  // yours. The same post may turn up in several reposts or on its own: keep one, and prefer
  // the original, whose link is its own rather than a repost's.
  function addQuoted(q, via, link, media) {
    const relation = RELATION[q?.degree];
    if (!relation || SELF.has(q.name.toLowerCase())) return null;
    const p = person(q.name, q.url, relation, q.headline, q.avatar || "");
    if (!p.posts.some(x => qkey(x) === qkey(q))) p.posts.push({ date: q.date || capturedAt, firstSeen: capturedAt, text: q.text, via, url: link, media });
    return relation;
  }

  function add(list, item, key) {
    const k = JSON.stringify(key(item));
    const old = list.find(x => JSON.stringify(key(x)) === k);
    if (!old) list.push(item);
    else {
      if (item.media?.length && !old.media?.length) old.media = item.media; // a later capture saw images that hadn't loaded before
      if (item.postDate && !old.postDate) old.postDate = item.postDate; // or read the post's time an earlier one missed
    }
  }

  // A link guessed from page data can leak across items. Any link attached to more
  // than one distinct post is wrong for all of them, so drop it.
  const owners = new Map();
  for (const r of items) {
    if (!r.url) continue;
    if (!owners.has(r.url)) owners.set(r.url, new Set());
    // By first line, not the whole text: LinkedIn re-renders some posts with more text
    // (a job card's title shows up twice once it loads), and the same post isn't two.
    owners.get(r.url).add(JSON.stringify([r.author?.name ?? null, cut(firstLine(r.text), 80)]));
  }
  const shared = new Set([...owners].filter(([, o]) => o.size > 1).map(([u]) => u));
  for (const r of items) if (shared.has(r.url)) r.url = "";
  if (shared.size) notes.push(`dropped ${shared.size} link(s) shared by different posts`);

  const stats = { total: 0, connection_posts: 0, following_posts: 0, network_activity: 0,
    promoted: 0, suggested: 0, outside: 0, pages: 0, prompts: 0 };

  for (const r of items) {
    stats.total++;
    const label = r.label || "", action = r.action || "";
    const a = r.actor || {}, au = r.author || {};
    const actor = a.name, adeg = a.degree, aurl = a.url;
    let name = au.name ?? "", deg = au.degree, url = au.url ?? "", headline = au.headline ?? "";
    let group = r.group || "", avatar = au.avatar || "", text = r.text ?? "";
    // Watchers before VERSION 7 kept the "Name and 190 others reacted" footer as text.
    const foot = text.split("\n").findIndex(l => REACTED.test(l));
    if (foot >= 0) text = text.split("\n").slice(0, foot).join("\n");
    // Watchers before VERSION 2 read the "• Following" badge as the headline.
    if (!deg && FOLLOWING.test(headline)) { deg = "Following"; headline = ""; }
    // Watchers before VERSION 3 read a group post's group as its author, the author and
    // badge ("Name • 2nd") as the headline, the group's logo as the photo, and its Join button as text.
    const inline = !deg && headline.match(INLINE_DEGREE);
    if (inline) {
      group = name; [, name, deg] = inline; headline = ""; url = "";
      if (/group-logo/.test(avatar)) avatar = "";
      text = text.replace(/^Join\n/, "");
    }
    const inGroup = group ? { group } : {};
    const button = r.button === "Join" ? undefined : r.button, date = r.date ?? null, link = r.url ?? "";
    const media = (r.media || []).map(m => ({ src: m.src, kind: m.kind ?? "image", alt: m.alt ?? "" }));
    let quoted = r.quoted;
    if (!quoted) { const sq = splitQuoted(text, capturedAt); if (sq) ({ text, quoted } = sq); }

    if (label === "promoted") { stats.promoted++; continue; }
    if (label === "suggested") { stats.suggested++; continue; }

    if (actor && action) {
      // Someone in your network acted on a post. LinkedIn shows these for people
      // you're connected to or follow; without a badge, assume a connection.
      // A grouped header ("A and B like this") becomes one entry per person.
      // Watchers before VERSION 8 kept "1 other connection" as an actor.
      let actors = r.actors?.length ? r.actors.filter(x => !OTHERS.test(" and " + x.name)) : splitNames(actor).map(n => ({ name: n }));
      if (actors.length === 1 && !r.actors?.length) actors = [{ name: actors[0].name, url: aurl, avatar: a.avatar || "" }];
      actors = actors.filter(x => !SELF.has(x.name.toLowerCase()));
      if (!actors.length) continue;
      stats.network_activity++;
      const snippet = firstLine(text), postDate = date ?? linkTime(link);
      for (const x of actors) {
        const p = person(x.name, x.url, adeg === "1st" || adeg == null ? "connection" : "following", "", x.avatar || "");
        if (action === "comment") {
          add(p.comments, { date: r.commentDate || capturedAt, postDate, firstSeen: capturedAt,
            text: r.comment || "", onPostBy: name, ...inGroup, snippet, url: link, media },
          c => [c.url || c.snippet, c.text]);
        } else {
          add(p.reactions, { date: capturedAt, postDate, firstSeen: capturedAt, kind: action,
            onPostBy: name, ...inGroup, snippet, url: link, media },
          c => [c.url || c.snippet, c.kind]);
        }
      }
      addQuoted(quoted, name, link, media);
      continue;
    }

    // A reposter outside your network (or a page) can still bring you a post from your people.
    const viaQuoted = () => {
      const rel = addQuoted(quoted, name, link, media);
      if (rel) stats[rel === "connection" ? "connection_posts" : "following_posts"]++;
      return !!rel;
    };
    if (!date && !deg) {
      // No author badge and no timestamp: a company page or a LinkedIn prompt.
      if (viaQuoted()) continue;
      if ((url || "").includes("/company/") && !button) stats.pages++;
      else stats.prompts++;
      continue;
    }
    if (SELF.has(name.toLowerCase())) continue;
    let p;
    if (deg === "1st") { p = person(name, url, "connection", headline, avatar); stats.connection_posts++; }
    // A Following badge, or no Follow button: you follow them. Group posts show no Follow
    // button for anyone, so there only the badge counts.
    else if (deg === "Following" || (!button && deg && !group)) { p = person(name, url, "following", headline, avatar); stats.following_posts++; }
    else { if (!viaQuoted()) stats.outside++; continue; }
    const reposted = quoted ? { reposted: quoted.name } : {};
    add(p.posts, { date: date || capturedAt, firstSeen: capturedAt, text, ...inGroup, ...reposted, url: link, media }, x => x.url || cut(x.text, 80));
    // The original's author is yours too: file it under them as well.
    addQuoted(quoted, name, link, media);
    // A post seen on its own replaces a copy seen inside someone's repost.
    if (!quoted) p.posts = p.posts.filter(x => !x.via || qkey(x) !== qkey({ text, url: link }));
  }

  for (const p of people.values()) for (const k of ["posts", "reactions", "comments"]) p[k].sort(byDateDesc);

  data.people = [...people.values()].sort(byKey("name"));
  data.synthetic = false;
  data.mergeVersion = VERSION;
  // One entry per capture: merging the same capture again replaces its numbers.
  const runs = (data.runs || []).filter(r => r.capturedAt !== capturedAt);
  data.runs = [...runs, { capturedAt, ...stats }].sort(byKey("capturedAt"));
  data.capturedAt = data.runs[data.runs.length - 1].capturedAt; // the newest capture, even when an older one is merged again

  // Quality: things that point at a watcher problem rather than a quiet feed.
  const mine = items.filter(r => r.actor || ["1st", "Following"].includes(r.author?.degree) || FOLLOWING.test(r.author?.headline || "") || RELATION[r.quoted?.degree]);
  const noLink = mine.filter(r => !r.url).length;
  const noComment = items.filter(r => r.action === "comment" && !r.comment).length;
  if (noLink || noComment) notes.push(`quality: ${noLink} of your people's items without a link, ${noComment} comments without text`);

  return { data, stats, notes };
}
