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

// "A and B", "A, B and C", "A and 3 others" -> the named people. Keeps "Sayan, PhD" together.
export function splitNames(s) {
  const head = (s || "").replace(/\s+and\s+\d+\s+others?$/i, "");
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
export const VERSION = 5;

// A post's id holds when it was created: its top bits are milliseconds since 1970.
// Boosted posts show "Promoted by …" where the time ("1w") would be, so this is their only date.
function linkTime(url) {
  const id = (url || "").match(/urn:li:(?:activity|ugcPost|share):(\d+)/)?.[1];
  if (!id) return null;
  const t = Number(BigInt(id) >> 22n);
  return t > Date.UTC(2010, 0) && t < Date.now() + 864e5 ? new Date(t).toISOString() : null;
}

const FOLLOWING = /^•\s*Following$/;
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
    owners.get(r.url).add(JSON.stringify([r.author?.name ?? null, cut(r.text || "", 80)]));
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

    if (label === "promoted") { stats.promoted++; continue; }
    if (label === "suggested") { stats.suggested++; continue; }

    if (actor && action) {
      // Someone in your network acted on a post. LinkedIn shows these for people
      // you're connected to or follow; without a badge, assume a connection.
      // A grouped header ("A and B like this") becomes one entry per person.
      let actors = r.actors?.length ? r.actors : splitNames(actor).map(n => ({ name: n }));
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
      continue;
    }

    if (!date && !deg) {
      // No author badge and no timestamp: a company page or a LinkedIn prompt.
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
    else { stats.outside++; continue; }
    add(p.posts, { date: date || capturedAt, firstSeen: capturedAt, text, ...inGroup, url: link, media }, x => x.url || cut(x.text, 80));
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
  const mine = items.filter(r => r.actor || ["1st", "Following"].includes(r.author?.degree) || FOLLOWING.test(r.author?.headline || ""));
  const noLink = mine.filter(r => !r.url).length;
  const noComment = items.filter(r => r.action === "comment" && !r.comment).length;
  if (noLink || noComment) notes.push(`quality: ${noLink} of your people's items without a link, ${noComment} comments without text`);

  return { data, stats, notes };
}
