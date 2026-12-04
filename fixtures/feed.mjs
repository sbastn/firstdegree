// Made-up feed items, one per shape the watcher has to read. Nobody here is real (ADR 0004).
// Each item is what the watcher sees of one `main [role="listitem"]`: its innerText lines,
// the profile and page links in it, its images, and the post link LinkedIn puts in the item.
// When LinkedIn changes a shape, copy the new lines from the feed tab's console
// (`li.innerText.split('\n')`), replace every name and word with made-up ones, and add it here.

export const ME = "Alex Rivera";

// A post's id holds when it was created: its top bits are milliseconds since 1970.
export const urn = (hoursAgo, n = 0) => `urn:li:activity:${(BigInt(Date.now() - hoursAgo * 36e5) << 22n) + BigInt(n)}`;

const profile = name => ({ text: name, href: `https://www.linkedin.com/in/${name.toLowerCase().normalize("NFKD").replace(/[^\x00-\x7F]/g, "").replace(/[^a-z]+/g, "-")}-fake/` });
const avatar = name => ({ alt: name, src: `https://media.licdn.com/dms/image/fake/profile-displayphoto-shrink_100_100/${encodeURIComponent(name)}.jpg`, width: 48 });
const FOOTER = ["Like", "Comment", "Repost", "Send"];

export const feed = [
  {
    shape: "connection post",
    lines: ["Feed post", "Maya Okafor", "• 1st", "Design systems lead at Fieldnote", "3h •",
      "We shipped the new token pipeline today.", "Three things we learned along the way.", "… more",
      "42 reactions", "4 comments", ...FOOTER],
    links: [profile("Maya Okafor")],
    images: [avatar("Maya Okafor"),
      { alt: "Token pipeline diagram", src: "https://media.licdn.com/dms/image/fake/feedshare-shrink_800/tokens.jpg", width: 552 }],
    urn: urn(3, 1),
  },
  {
    shape: "followed post",
    lines: ["Feed post", "Jonah Weiss", "• Following", "Founder, Tidewater Analytics", "1d •",
      "Hiring two analysts in Lisbon.", "12 reactions", ...FOOTER],
    links: [profile("Jonah Weiss")],
    images: [avatar("Jonah Weiss")],
    urn: urn(24, 2),
  },
  {
    shape: "post from outside your network",
    lines: ["Feed post", "Rowan Hale", "• 3rd+", "Growth advisor", "2d •", "Follow",
      "Ten habits of top performers.", "900 reactions", ...FOOTER],
    links: [profile("Rowan Hale")],
    images: [avatar("Rowan Hale")],
    urn: urn(48, 3),
  },
  {
    shape: "group post",
    lines: ["Feed post", "Design Ops Circle", "Ana Ferreira • 1st", "UX researcher", "5h •", "Join",
      "Anyone running diary studies with fewer than five people?", "3 comments", ...FOOTER],
    links: [profile("Ana Ferreira")],
    images: [avatar("Ana Ferreira")],
    urn: urn(5, 4),
  },
  {
    shape: "comment",
    lines: ["Feed post", "Kenji Mori commented", "Lena Brandt", "• 2nd", "Performance engineer", "Follow", "1w •",
      "Caching is a promise you make to your future self.", "… more", "8 reactions", ...FOOTER,
      "Kenji Mori", "• 1st", "Frontend engineer at Parcel & Pine", "2d", "Great point about invalidation.", "Like", "Reply"],
    links: [profile("Kenji Mori"), profile("Lena Brandt")],
    images: [avatar("Kenji Mori"), avatar("Lena Brandt")],
    urn: urn(168, 5),
  },
  {
    shape: "edited comment",
    lines: ["Feed post", "Priya Raman commented", "Lena Brandt", "• 2nd", "Performance engineer", "Follow", "3d •",
      "Measure before you optimise.", "15 reactions", ...FOOTER,
      "Priya Raman", "• 1st", "Head of product at Loomwork", "(edited) 2d", "Edited", "Agreed, and measure after too.", "Like", "Reply"],
    links: [profile("Priya Raman"), profile("Lena Brandt")],
    images: [avatar("Priya Raman")],
    urn: urn(72, 6),
  },
  {
    shape: "grouped reaction",
    lines: ["Feed post", "Tomás Lindqvist and Léa Novak like this", "Noor Haddad", "• 3rd+", "Payments lawyer", "Follow", "4d •",
      "What the new instant payments rule means for small banks.", "Noor Haddad and 60 others reacted", ...FOOTER],
    links: [profile("Tomás Lindqvist"), profile("Léa Novak"), profile("Noor Haddad")],
    images: [avatar("Tomás Lindqvist"), avatar("Léa Novak")],
    urn: urn(96, 7),
  },
  {
    shape: "reaction by one connection and a count",
    lines: ["Feed post", "Sam Adeyemi and 1 other connection like this", "Noor Haddad", "• 3rd+", "Payments lawyer", "Follow", "16h •",
      "Banks can't wait on stronger encryption.", "210 reactions", ...FOOTER],
    links: [profile("Sam Adeyemi"), profile("Noor Haddad")],
    images: [avatar("Sam Adeyemi")],
    urn: urn(16, 8),
  },
  {
    shape: "reaction by a count only",
    lines: ["Feed post", "2 other connections like this", "Noor Haddad", "• 3rd+", "Payments lawyer", "Follow", "20h •",
      "Settlement windows are shrinking.", "75 reactions", ...FOOTER],
    links: [profile("Noor Haddad")],
    images: [],
    urn: urn(20, 9),
  },
  {
    shape: "repost with thoughts",
    lines: ["Feed post", "Sam Adeyemi", "• 1st", "Engineering manager, platform", "6h •",
      "Worth reading, especially the part on handovers.",
      "Priya Raman", "• 1st", "Head of product at Loomwork", "2d •", "Our on-call rotation, one year in.", "… more",
      "30 reactions", ...FOOTER],
    links: [profile("Sam Adeyemi"), profile("Priya Raman")],
    images: [avatar("Sam Adeyemi"), avatar("Priya Raman")],
    urn: urn(6, 10),
  },
  {
    shape: "promoted",
    lines: ["Feed post", "Brightwave Cloud", "12,400 followers", "Promoted", "Scale without the bill shock.", "Learn more", ...FOOTER],
    links: [{ text: "Brightwave Cloud", href: "https://www.linkedin.com/company/brightwave-fake/" }],
    images: [],
  },
  {
    shape: "suggested",
    lines: ["Feed post", "Suggested", "Casey Moreau", "• 3rd+", "Keynote speaker", "Follow", "4d •",
      "Leadership is a verb.", "2,300 reactions", ...FOOTER],
    links: [profile("Casey Moreau")],
    images: [],
    urn: urn(96, 11),
  },
  {
    shape: "company page",
    lines: ["Feed post", "Fieldnote", "8,120 followers", "Our spring release notes are up.", "40 reactions", ...FOOTER],
    links: [{ text: "Fieldnote", href: "https://www.linkedin.com/company/fieldnote-fake/" }],
    images: [],
  },
  {
    shape: "your own post",
    lines: ["Feed post", ME, "Product engineer", "1h •", "Notes from this week's retro.", "5 reactions", ...FOOTER],
    links: [profile(ME)],
    images: [],
    urn: urn(1, 12),
  },
  {
    shape: "your own reaction",
    lines: ["Feed post", `${ME} likes this`, "Maya Okafor", "• 1st", "Design systems lead at Fieldnote", "2d •",
      "Tokens are an API.", "18 reactions", ...FOOTER],
    links: [profile(ME), profile("Maya Okafor")],
    images: [],
    urn: urn(48, 13),
  },
];
