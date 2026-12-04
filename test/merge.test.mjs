// How merge.js sorts what the watcher read: your people's posts, reactions and comments,
// and everything else counted as noise.
import { test } from "node:test";
import assert from "node:assert/strict";
import { captureFeed } from "./feed-page.mjs";
import { feed, ME } from "../fixtures/feed.mjs";
import { merge, splitNames, VERSION } from "../extension/merge.js";

const cap = captureFeed(feed);
const { data, stats, notes } = merge(null, cap, ME);
const who = name => data.people.find(p => p.name === name);
const counts = p => ({ relation: p.relation, posts: p.posts.length, reactions: p.reactions.length, comments: p.comments.length });

test("your people, and what each of them did", () => {
  assert.deepEqual(Object.fromEntries(data.people.map(p => [p.name, counts(p)])), {
    "Ana Ferreira": { relation: "connection", posts: 1, reactions: 0, comments: 0 },
    "Jonah Weiss": { relation: "following", posts: 1, reactions: 0, comments: 0 },
    "Kenji Mori": { relation: "connection", posts: 0, reactions: 0, comments: 1 },
    "Léa Novak": { relation: "connection", posts: 0, reactions: 1, comments: 0 },
    "Maya Okafor": { relation: "connection", posts: 1, reactions: 0, comments: 0 },
    "Priya Raman": { relation: "connection", posts: 1, reactions: 0, comments: 1 },
    "Sam Adeyemi": { relation: "connection", posts: 1, reactions: 1, comments: 0 },
    "Tomás Lindqvist": { relation: "connection", posts: 0, reactions: 1, comments: 0 },
  });
  assert.ok(data.people.every(p => p.profileUrl), "everyone keeps a profile link");
});

test("the run's counts", () => {
  assert.deepEqual(stats, { total: feed.length, connection_posts: 3, following_posts: 1, network_activity: 4,
    promoted: 1, suggested: 1, outside: 1, pages: 1, prompts: 0 });
  assert.deepEqual(notes, []);
  assert.equal(data.mergeVersion, VERSION);
  assert.equal(data.runs.length, 1);
});

test("a post keeps its time, text, group, image and link", () => {
  const [maya] = who("Maya Okafor").posts;
  assert.equal(maya.date, cap.items[0].date);
  assert.match(maya.url, /urn:li:activity:/);
  assert.equal(maya.media.length, 1);
  assert.equal(who("Ana Ferreira").posts[0].group, "Design Ops Circle");
});

test("a comment is dated when it was written, and points at the post", () => {
  const [c] = who("Kenji Mori").comments;
  assert.equal(c.text, "Great point about invalidation.");
  assert.equal(c.onPostBy, "Lena Brandt");
  assert.equal(c.date, cap.items.find(r => r.actor?.name === "Kenji Mori").commentDate);
  assert.equal(c.snippet, "Caching is a promise you make to your future self.");
});

test("a reaction is dated at capture, with the post's own date kept apart (ADR 0003, 0006)", () => {
  const [r] = who("Sam Adeyemi").reactions;
  assert.equal(r.kind, "like");
  assert.equal(r.date, data.capturedAt);
  assert.equal(r.postDate, cap.items.find(x => x.actor?.name === "Sam Adeyemi").date);
});

test("a repost with thoughts credits both the reposter and the original's author", () => {
  const [sam] = who("Sam Adeyemi").posts;
  assert.equal(sam.reposted, "Priya Raman");
  const [priya] = who("Priya Raman").posts;
  assert.equal(priya.text, "Our on-call rotation, one year in.");
  assert.equal(priya.via, "Sam Adeyemi");
});

test("your own posts and reactions stay out, and a count is never a person", () => {
  assert.equal(who(ME), undefined);
  assert.ok(!data.people.some(p => /other connection/.test(p.name)));
  assert.ok(!who("Maya Okafor").posts.some(p => p.text === "Tokens are an API."));
});

test("merging the same capture again changes nothing", () => {
  const again = merge(data, cap, ME).data;
  assert.deepEqual(again, data);
});

test("a later capture adds to the network without repeating what it already has", () => {
  const later = { ...cap, capturedAt: new Date(Date.parse(cap.capturedAt) + 36e5).toISOString() };
  const next = merge(data, later, ME).data;
  assert.equal(next.runs.length, 2);
  assert.deepEqual(next.people.map(counts), data.people.map(counts));
});

test("a merge needs your name", () => {
  assert.throws(() => merge(null, cap, ""), /Set your name first/);
});

test("a link claimed by two different posts is dropped from both", () => {
  const items = cap.items.filter(r => ["Maya Okafor", "Jonah Weiss"].includes(r.author.name) && !r.actor);
  const url = items[0].url;
  const shared = { capturedAt: cap.capturedAt, items: items.map(r => ({ ...r, url })) };
  const out = merge(null, shared, ME);
  assert.deepEqual(out.data.people.flatMap(p => p.posts.map(x => x.url)), ["", ""]);
  assert.match(out.notes.join(), /dropped 1 link/);
});

test("captures saved by older watchers are read the way the current one would read them", () => {
  const old = structuredClone(cap.items.find(r => r.actor?.name === "Sam Adeyemi"));
  old.actors.push({ name: "1 other connection" }); // before VERSION 8
  old.text += "\nNoor Haddad and 209 others reacted"; // before VERSION 7
  const people = merge(null, { capturedAt: cap.capturedAt, items: [old] }, ME).data.people;
  assert.deepEqual(people.map(p => p.name), ["Sam Adeyemi"]);
  assert.equal(people[0].reactions[0].snippet, "Banks can't wait on stronger encryption.");
});

test("splitNames: several people, counts and credentials", () => {
  const cases = {
    "Ana Ferreira and Kenji Mori": ["Ana Ferreira", "Kenji Mori"],
    "Ana Ferreira, Kenji Mori and Léa Novak": ["Ana Ferreira", "Kenji Mori", "Léa Novak"],
    "Ana Ferreira and 3 others": ["Ana Ferreira"],
    "Ana Ferreira and 1,204 others": ["Ana Ferreira"],
    "Ana Ferreira and 1 other connection": ["Ana Ferreira"],
    "Ana Ferreira, Kenji Mori and 25 other connections": ["Ana Ferreira", "Kenji Mori"],
    "1 other connection": [],
    "Ana Ferreira, PhD and Kenji Mori": ["Ana Ferreira, PhD", "Kenji Mori"],
    "Dana Other": ["Dana Other"],
  };
  for (const [s, want] of Object.entries(cases)) assert.deepEqual(splitNames(s), want, s);
});
