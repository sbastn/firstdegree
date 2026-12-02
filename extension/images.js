// Save profile photos and post images into the extension's store.
// LinkedIn's image links are signed and expire, so this runs right after each merge.
import * as store from "./store.js";

async function sha1(s) {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// Post images are named by their link without the expiring signature, so the same
// image seen in two captures (or on a post and a reaction to it) is saved once.
export const mediaKey = async src => `media/${(await sha1(src.split("?")[0])).slice(0, 16)}.jpg`;

async function fetchBlob(url) {
  const r = await fetch(url, { credentials: "omit" });
  if (!r.ok) throw new Error(r.status);
  return r.blob();
}

/** Fetches what's missing and records each saved image's key on the data. Mutates data. */
export async function saveImages(data, progress = () => {}) {
  const have = new Set(await store.keys("images"));
  // Links that failed once have expired for good: don't fetch them again on every capture.
  const dead = new Set(data.deadImageLinks || []);
  const jobs = [];
  for (const p of data.people) {
    const key = `avatars/${p.id}.jpg`;
    if (p.avatarUrl && !dead.has(p.avatarUrl) && (!have.has(key) || p.avatarUrl !== p.avatarFrom)) {
      jobs.push({ url: p.avatarUrl, key, ok: () => { p.avatarFrom = p.avatarUrl; } });
    }
    for (const k of ["posts", "reactions", "comments"]) {
      for (const item of p[k]) for (const m of item.media || []) {
        m.key = await mediaKey(m.src);
        if (!have.has(m.key) && !dead.has(m.src) && !jobs.some(j => j.key === m.key)) jobs.push({ url: m.src, key: m.key });
      }
    }
  }

  let saved = 0, failed = 0, next = 0;
  progress(0, jobs.length);
  const worker = async () => {
    while (next < jobs.length) {
      const j = jobs[next++];
      try { await store.put("images", j.key, await fetchBlob(j.url)); have.add(j.key); j.ok?.(); saved++; }
      catch (e) { failed++; if (/^4\d\d$/.test(e.message)) dead.add(j.url); } // offline isn't expired
      progress(saved + failed, jobs.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  data.deadImageLinks = [...dead];

  for (const p of data.people) {
    if (have.has(`avatars/${p.id}.jpg`)) p.avatar = `avatars/${p.id}.jpg`;
    for (const k of ["posts", "reactions", "comments"]) for (const item of p[k]) for (const m of item.media || []) {
      if (have.has(m.key)) m.file = m.key;
      delete m.key;
    }
  }
  return { saved, failed };
}
