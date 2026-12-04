// What the watcher reads from each shape of feed item. A failure here after a LinkedIn
// change means the fixture's lines no longer match the feed: see docs/when-linkedin-changes.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { captureFeed } from "./feed-page.mjs";
import { feed } from "../fixtures/feed.mjs";

const read = shape => {
  const item = feed.find(f => f.shape === shape);
  assert.ok(item, `no fixture for ${shape}`);
  const [r] = captureFeed([item]).items;
  return r;
};
const names = r => r.actors.map(a => a.name);
const hoursAgo = iso => Math.round((Date.now() - new Date(iso)) / 36e5);

test("a connection's post: author, badge, headline, time, text, image and link", () => {
  const r = read("connection post");
  assert.equal(r.author.name, "Maya Okafor");
  assert.equal(r.author.degree, "1st");
  assert.equal(r.author.headline, "Design systems lead at Fieldnote");
  assert.match(r.author.url, /\/in\/maya-okafor-fake\/$/);
  assert.match(r.author.avatar, /profile-displayphoto/);
  assert.equal(r.ago, "3h");
  assert.equal(hoursAgo(r.date), 3);
  assert.equal(r.text, "We shipped the new token pipeline today.\nThree things we learned along the way.");
  assert.deepEqual(r.media, [{ src: "https://media.licdn.com/dms/image/fake/feedshare-shrink_800/tokens.jpg", kind: "image", alt: "Token pipeline diagram" }]);
  assert.match(r.url, /^https:\/\/www\.linkedin\.com\/feed\/update\/urn:li:activity:\d+\/$/);
  assert.equal(r.linkSource, "dom");
});

test("a followed person's post carries the Following badge", () => {
  const r = read("followed post");
  assert.equal(r.author.degree, "Following");
  assert.equal(r.text, "Hiring two analysts in Lisbon.");
});

test("a post from outside your network keeps its Follow button out of the text", () => {
  const r = read("post from outside your network");
  assert.equal(r.author.degree, "3rd+");
  assert.equal(r.button, "Follow");
  assert.equal(r.text, "Ten habits of top performers.");
});

test("a group post is filed under its author, with the group's Join button left out", () => {
  const r = read("group post");
  assert.equal(r.group, "Design Ops Circle");
  assert.equal(r.author.name, "Ana Ferreira");
  assert.equal(r.author.degree, "1st");
  assert.equal(r.button, undefined);
  assert.equal(r.text, "Anyone running diary studies with fewer than five people?");
});

test("a comment: the commenter, their badge, the comment and its time", () => {
  const r = read("comment");
  assert.equal(r.action, "comment");
  assert.deepEqual(names(r), ["Kenji Mori"]);
  assert.equal(r.actor.degree, "1st");
  assert.equal(r.comment, "Great point about invalidation.");
  assert.equal(hoursAgo(r.commentDate), 48);
  assert.equal(r.author.name, "Lena Brandt");
  assert.equal(r.text, "Caching is a promise you make to your future self.");
});

test("an edited comment reads its time past the (edited) mark and skips the Edited label", () => {
  const r = read("edited comment");
  assert.equal(r.comment, "Agreed, and measure after too.");
  assert.equal(hoursAgo(r.commentDate), 48);
});

test("a grouped reaction names each person, with their links and photos", () => {
  const r = read("grouped reaction");
  assert.equal(r.action, "like");
  assert.deepEqual(names(r), ["Tomás Lindqvist", "Léa Novak"]);
  assert.ok(r.actors.every(a => a.url && a.avatar));
  assert.equal(r.text, "What the new instant payments rule means for small banks.", "the 'and 60 others reacted' footer isn't text");
});

test("'and 1 other connection' is a count, not a person", () => {
  assert.deepEqual(names(read("reaction by one connection and a count")), ["Sam Adeyemi"]);
  assert.deepEqual(names(read("reaction by a count only")), []);
});

test("a repost with thoughts keeps the original apart, under its own author", () => {
  const r = read("repost with thoughts");
  assert.equal(r.author.name, "Sam Adeyemi");
  assert.equal(r.text, "Worth reading, especially the part on handovers.");
  assert.equal(r.quoted.name, "Priya Raman");
  assert.equal(r.quoted.degree, "1st");
  assert.equal(r.quoted.headline, "Head of product at Loomwork");
  assert.equal(r.quoted.text, "Our on-call rotation, one year in.");
  assert.match(r.quoted.url, /\/in\/priya-raman-fake\/$/);
});

test("promoted and suggested items are labelled", () => {
  assert.equal(read("promoted").label, "promoted");
  assert.equal(read("suggested").label, "suggested");
});

test("a company page has no badge and no time", () => {
  const r = read("company page");
  assert.equal(r.author.degree, undefined);
  assert.equal(r.date, undefined);
  assert.match(r.author.url, /\/company\//);
});
