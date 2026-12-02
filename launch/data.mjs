// Made-up people and feed for the launch video. Nobody here is real.
// Dates are relative to the moment of recording, so "3h" stays "3h".

const H = 36e5;

// Your people: what the viewer keeps.
export const people = [
  { id: "maya-okafor", name: "Maya Okafor", headline: "Design systems lead at Fieldnote", relation: "connection" },
  { id: "tomas-lindqvist", name: "Tomás Lindqvist", headline: "Staff engineer, payments", relation: "connection" },
  { id: "priya-raman", name: "Priya Raman", headline: "Head of product at Loomwork", relation: "connection" },
  { id: "jonah-weiss", name: "Jonah Weiss", headline: "Founder, Tidewater Analytics", relation: "following" },
  { id: "ana-ferreira", name: "Ana Ferreira", headline: "UX researcher", relation: "connection" },
  { id: "kenji-mori", name: "Kenji Mori", headline: "Frontend engineer at Parcel & Pine", relation: "connection" },
  { id: "lea-novak", name: "Léa Novak", headline: "Product designer, ex-agency", relation: "connection" },
  { id: "sam-adeyemi", name: "Sam Adeyemi", headline: "Engineering manager, platform", relation: "connection" },
  { id: "rosa-delgado", name: "Rosa Delgado", headline: "Design director at Northbeam", relation: "following" },
  { id: "omar-haddad", name: "Omar Haddad", headline: "CTO at Brightline Health", relation: "connection" },
  { id: "ines-costa", name: "Inês Costa", headline: "Accessibility specialist", relation: "connection" },
  { id: "ben-carter", name: "Ben Carter", headline: "Product engineer", relation: "connection" },
];

// [person, hours ago, text, media?]
const posts = [
  ["maya-okafor", 2, "We deleted 140 one-off button styles this quarter. The design system now has four. Nobody has asked for a fifth yet.", "chart"],
  ["priya-raman", 5, "Hiring a senior product designer for a small team that ships weekly. You'd own onboarding end to end. DMs open."],
  ["tomas-lindqvist", 9, "Wrote up how we made refunds idempotent without a distributed lock. Short version: the database already knew how."],
  ["jonah-weiss", 14, "Year one numbers: 31 customers, zero sales calls, one very patient bank."],
  ["ana-ferreira", 20, "Five interviews in, the pattern is clear: people don't read the settings page, they search for it."],
  ["rosa-delgado", 27, "Our design system docs now open with the components people misuse most, not the ones we're proudest of.", "board"],
  ["kenji-mori", 33, "Shipped container queries in production. The card grid finally behaves in the sidebar."],
  ["omar-haddad", 41, "We're moving on-call to a follow-the-sun rotation. Sleep is a reliability feature."],
  ["ines-costa", 52, "Reminder: a focus ring is not a bug. Please stop filing it as one."],
  ["lea-novak", 60, "Took a month off client work to rebuild my portfolio around three projects instead of twelve."],
];

// [person, hours ago, comment, on post by, snippet]
const comments = [
  ["kenji-mori", 3, "We did the same audit last spring. Tokens first, then components, or the design system drifts back.", "Maya Okafor", "We deleted 140 one-off button styles this quarter."],
  ["sam-adeyemi", 8, "Saving this for our next incident review.", "Tomás Lindqvist", "Wrote up how we made refunds idempotent."],
  ["lea-novak", 12, "Happy to intro a couple of people who'd be a great fit.", "Priya Raman", "Hiring a senior product designer for a small team."],
  ["ben-carter", 22, "Search-first settings is underrated. Ours went from 9 clicks to one field.", "Ana Ferreira", "Five interviews in, the pattern is clear."],
  ["ines-costa", 30, "Love that the docs lead with misuse. Can you share how you picked them?", "Rosa Delgado", "Our design system docs now open with the components people misuse most."],
  ["priya-raman", 45, "This is the way.", "Omar Haddad", "We're moving on-call to a follow-the-sun rotation."],
];

// [person, kind, on post by, snippet]
const reactions = [
  ["omar-haddad", "insightful", "Maya Okafor", "We deleted 140 one-off button styles this quarter."],
  ["sam-adeyemi", "like", "Kenji Mori", "Shipped container queries in production."],
  ["ana-ferreira", "celebrate", "Jonah Weiss", "Year one numbers: 31 customers, zero sales calls."],
  ["ben-carter", "like", "Hana Sato", "What a design system review looks like when nobody's defensive."],
  ["maya-okafor", "support", "Inês Costa", "Reminder: a focus ring is not a bug."],
  ["tomas-lindqvist", "repost", "Priya Raman", "Hiring a senior product designer."],
  ["rosa-delgado", "love", "Léa Novak", "Took a month off client work to rebuild my portfolio."],
  ["jonah-weiss", "insightful", "Felix Brandt", "Pricing pages are where product strategy goes to be honest."],
];

export function viewerData(now = Date.now()) {
  const iso = h => new Date(now - h * H).toISOString().slice(0, 16);
  // Made-up post links in LinkedIn's shape, so items show the "open on LinkedIn" arrow. Never visited.
  let n = 0; const link = () => `https://www.linkedin.com/feed/update/urn:li:activity:73000000000000${String(++n).padStart(5, "0")}/`;
  const byId = Object.fromEntries(people.map(p => [p.id, { ...p, profileUrl: "", posts: [], comments: [], reactions: [] }]));
  for (const [id, h, text, art] of posts)
    byId[id].posts.push({ date: iso(h), firstSeen: iso(h), text, url: link(), media: art ? [{ file: `media/${art}.svg`, kind: "image", alt: "" }] : [] });
  for (const [id, h, text, by, snippet] of comments)
    byId[id].comments.push({ date: iso(h), postDate: iso(h + 6), firstSeen: iso(h), text, onPostBy: by, snippet, url: link(), media: [] });
  reactions.forEach(([id, kind, by, snippet], i) =>
    byId[id].reactions.push({ date: iso(1 + i * 3), postDate: iso(10 + i * 4), firstSeen: iso(1 + i * 3), kind, onPostBy: by, snippet, url: link(), media: [] }));
  const run = (h, total, kept, promoted, outside, suggested) => ({
    capturedAt: iso(h), total, connection_posts: Math.round(kept * 0.4), following_posts: Math.round(kept * 0.1),
    network_activity: kept - Math.round(kept * 0.4) - Math.round(kept * 0.1), promoted, suggested, outside, pages: 0, prompts: total - kept - promoted - outside - suggested,
  });
  return {
    synthetic: true,
    capturedAt: iso(0.2),
    people: Object.values(byId),
    runs: [run(48.5, 96, 35, 21, 33, 5), run(24.3, 104, 40, 22, 35, 4), run(0.2, 108, 38, 23, 39, 6)],
  };
}

// The feed as it scrolls by in the video. "keep" marks what the viewer keeps.
export const feed = [
  { name: "Maya Okafor", degree: "1st", headline: "Design systems lead at Fieldnote", time: "2h", text: "We deleted 140 one-off button styles this quarter. The design system now has four.", art: "chart", keep: true },
  { label: "Promoted", name: "Northwind Cloud", headline: "Sponsored", text: "Is your data stack holding you back? Download the 2027 benchmark report.", cta: "Download" },
  { action: "Tomás Lindqvist commented on this", name: "Alex Moreau", degree: "3rd+", headline: "Payments consultant", time: "1d", text: "Idempotency keys are a contract, not a header.", keep: true },
  { label: "Suggested", name: "Growth Tactics Daily", headline: "128,402 followers", text: "7 hooks that will 10x your engagement (number 4 will surprise you).", cta: "Follow" },
  { name: "Priya Raman", degree: "1st", headline: "Head of product at Loomwork", time: "5h", text: "Hiring a senior product designer for a small team that ships weekly.", keep: true },
  { name: "Dana Whitfield", degree: "3rd+", headline: "Keynote speaker · Author · Futurist", time: "4h", text: "I asked 1,000 CEOs one question. Their answers will change how you lead.", cta: "Follow" },
  { label: "Promoted", name: "Quillbase", headline: "Sponsored", text: "Meet the AI note-taker your team will actually use. Start free today.", cta: "Learn more" },
  { name: "Ana Ferreira", degree: "1st", headline: "UX researcher", time: "20h", text: "Five interviews in, the pattern is clear: people don't read the settings page, they search for it.", keep: true },
  { label: "Suggested", name: "Remote Jobs Hub", headline: "Jobs you may be interested in", text: "Senior Growth Ninja · Rockstar Ventures · 412 applicants", cta: "Follow" },
  { name: "Rosa Delgado", degree: "2nd", headline: "Design director at Northbeam", time: "1d", text: "Our design system docs now open with the components people misuse most.", art: "board", keep: true },
  { name: "Marcus Hale", degree: "3rd+", headline: "Helping coaches scale to 7 figures", time: "6h", text: "Agree? 👇 Comment YES and I'll send you my framework.", cta: "Follow" },
  { label: "Promoted", name: "Brightway Insurance", headline: "Sponsored", text: "Protect what matters. Get a quote in 60 seconds.", cta: "Get quote" },
  { name: "Kenji Mori", degree: "1st", headline: "Frontend engineer at Parcel & Pine", time: "1d", text: "Shipped container queries in production. The card grid finally behaves.", keep: true },
  { label: "Suggested", name: "Leadership Lessons", headline: "52,118 followers", text: "Your network is your net worth. Repost if you agree. ♻️", cta: "Follow" },
];

export const capture = { total: 108, kept: 38 };
