// Turn the captures the watcher handed over into the network the viewer shows.
import * as store from "./store.js";
import { merge, VERSION } from "./merge.js";
import { saveImages } from "./images.js";

export async function getMe() {
  const { me } = await chrome.storage.local.get("me");
  return me || [];
}

// A network merged by an older merge.js is rebuilt from its raw captures, oldest first,
// so a fix to the sorting reaches everything captured before it.
async function rebuild(old, me, status) {
  const captures = (await store.entries("captures")).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, c]) => c);
  if (!captures.length) return old;
  status("Updating your network…", { reset: true });
  let data = null;
  for (const cap of captures) data = merge(data, cap, me).data;
  // Keep track of which photo link each saved avatar came from, so unchanged ones aren't fetched again.
  const before = new Map(old.people.map(p => [p.id, p]));
  for (const p of data.people) if (before.get(p.id)?.avatarFrom) p.avatarFrom = before.get(p.id).avatarFrom;
  data.deadImageLinks = old.deadImageLinks;
  data.imagesPending = true;
  await store.put("kv", "data", data);
  return data;
}

function summary(runs) {
  const s = runs.at(-1).stats, yours = s.connection_posts + s.following_posts + s.network_activity;
  return `Captured ${s.total} feed items, ${yours} from your network.`;
}

/**
 * Merges every pending capture, then saves any images still missing.
 * status(text) is called as it goes; returns the merged runs' stats.
 */
export async function ingestPending(status = () => {}, merged = async () => {}) {
  const pending = await store.entries("pending");
  let data = await store.get("kv", "data");
  const runs = [];
  const me = await getMe();
  if (data && data.mergeVersion !== VERSION && me.length) {
    data = await rebuild(data, me, status);
    await merged();
  }
  if (pending.length) {
    if (!me.length) throw new Error("Set your name in the extension's toolbar button first.");
    for (const [id, cap] of pending) {
      const r = merge(data, cap, me);
      data = r.data;
      runs.push(r);
      data.imagesPending = true;
      await store.put("captures", cap.capturedAt, cap);
      await store.put("kv", "data", data);
      await store.del("pending", id);
    }
    status(summary(runs), { reset: true });
    await merged(); // show the new items now; images follow quietly
  }
  // The flag stays set until a save finishes, so a viewer closed mid-way tries again next time.
  if (!data?.imagesPending) return runs;
  const { failed } = await saveImages(data);
  delete data.imagesPending;
  await store.put("kv", "data", data);
  const lost = failed ? `${failed} image${failed === 1 ? "" : "s"} couldn’t be saved; their links had expired.` : "";
  if (runs.length) { if (lost) status(`${summary(runs)} ${lost}`); }
  else status(lost);
  return runs;
}
