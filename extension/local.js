// The viewer's data when it runs inside the extension: the network and its images
// come from the extension's store, and new captures are merged as they arrive.
import * as store from "./store.js";
import { ingestPending, getMe } from "./ingest.js";

let urls = [];

// The stored data names images by key; the page needs a URL for each.
async function withImages(data) {
  const blobs = new Map(await store.entries("images"));
  const old = urls; urls = [];
  const url = key => { const b = blobs.get(key); if (!b) return ""; const u = URL.createObjectURL(b); urls.push(u); return u; };
  data = structuredClone(data);
  for (const p of data.people) {
    p.avatar = p.avatar ? url(p.avatar) : "";
    for (const k of ["posts", "reactions", "comments"]) for (const it of p[k]) for (const m of it.media || []) m.file = m.file ? url(m.file) : "";
  }
  return { data, release: () => old.forEach(u => URL.revokeObjectURL(u)) };
}

export async function start(ui) {
  const refresh = async () => {
    const stored = await store.get("kv", "data");
    if (!stored) return ui.empty();
    const { data, release } = await withImages(stored);
    ui.show(data);
    release();
  };
  // One merge at a time, even with two viewer tabs open.
  const run = () => navigator.locks.request("fd-ingest", () => ingestPending(ui.status, refresh))
    .then(refresh, err => ui.status(err.message, { force: true }));

  // The extension asks an open viewer to come forward when a capture arrives.
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (msg.type !== "show") return;
    reply({ shown: true });
    chrome.tabs.getCurrent(t => { chrome.tabs.update(t.id, { active: true }); chrome.windows.update(t.windowId, { focused: true }); });
    run();
  });

  await refresh();
  await run();
}

// ---------- backup ----------
const toDataURL = blob => new Promise((resolve, reject) => {
  const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error); r.readAsDataURL(blob);
});

export async function exportBackup() {
  const [data, captures, images, me] = await Promise.all([store.get("kv", "data"), store.entries("captures"), store.entries("images"), getMe()]);
  const backup = {
    format: "firstdegree-backup", version: 1, exportedAt: new Date().toISOString(), me,
    data: data || null, captures: captures.map(([, c]) => c),
    images: Object.fromEntries(await Promise.all(images.map(async ([k, b]) => [k, await toDataURL(b)]))),
  };
  const a = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: "application/json" })),
    download: `firstdegree-backup-${new Date().toISOString().slice(0, 10)}.json`,
  });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

/** Replaces everything stored with the backup's contents. */
export async function importBackup(file) {
  let b;
  try { b = JSON.parse(await file.text()); } catch { throw new Error("That file isn’t a 1st degree backup."); }
  if (b?.format !== "firstdegree-backup" || !b.data?.people) throw new Error("That file isn’t a 1st degree backup.");
  if (await store.get("kv", "data") && !confirm(`Replace your current network with the backup from ${b.exportedAt?.slice(0, 10) || "this file"}?`)) return false;
  const images = await Promise.all(Object.entries(b.images || {}).map(async ([k, u]) => [k, await (await fetch(u)).blob()]));
  await Promise.all(["kv", "captures", "images"].map(s => store.clear(s)));
  await store.put("kv", "data", b.data);
  for (const c of b.captures || []) await store.put("captures", c.capturedAt, c);
  for (const [k, blob] of images) await store.put("images", k, blob);
  if (b.me?.length && !(await getMe()).length) await chrome.storage.local.set({ me: b.me });
  return true;
}
