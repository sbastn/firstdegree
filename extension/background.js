// Opens the feed for a capture, adds the watcher to that tab, and receives what it captured.
import * as store from "./store.js";

const FEED = "https://www.linkedin.com/feed/";

// Tabs opened by Capture. Only these get the watcher: browsing LinkedIn otherwise records nothing.
async function watched() { return (await chrome.storage.session.get("watch")).watch || []; }
async function setWatched(ids) { await chrome.storage.session.set({ watch: ids }); }

// Already on the feed: watch that tab rather than opening another. The host permission
// is what lets us read a LinkedIn tab's URL; both scripts are safe to add twice.
async function startCapture() {
  const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (active?.url?.startsWith(FEED)) {
    const ids = await watched();
    if (!ids.includes(active.id)) await setWatched([...ids, active.id]);
    if (active.status === "complete") await inject(active.id);
    return;
  }
  const tab = await chrome.tabs.create({ url: FEED });
  await setWatched([...(await watched()), tab.id]);
}

async function inject(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["bridge.js"] });
  await chrome.scripting.executeScript({ target: { tabId }, files: ["watcher.js"], world: "MAIN" });
}

chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== "complete" || !tab.url?.startsWith(FEED)) return;
  if ((await watched()).includes(tabId)) inject(tabId).catch(err => console.warn("firstdegree: couldn't add the watcher", err));
});
chrome.tabs.onRemoved.addListener(async tabId => {
  const ids = await watched();
  if (ids.includes(tabId)) await setWatched(ids.filter(id => id !== tabId));
});

// An open viewer answers and brings itself to the front; otherwise open one.
async function showViewer(opener) {
  try {
    const r = await chrome.runtime.sendMessage({ type: "show" });
    if (r?.shown) return;
  } catch {} // no viewer open
  await chrome.tabs.create({ url: "viewer.html", ...(opener ? { index: opener.index + 1, openerTabId: opener.id } : {}) });
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    if (msg.type === "start") { await startCapture(); return { ok: true }; }
    if (msg.type === "view") { await showViewer(); return { ok: true }; }
    if (msg.type === "capture" && sender.tab) {
      await store.put("pending", undefined, msg.capture);
      await showViewer(sender.tab);
      return { ok: true, items: msg.capture.items.length };
    }
    return { ok: false, error: "unknown message" };
  })().then(reply, err => reply({ ok: false, error: String(err.message || err) }));
  return true; // the reply comes asynchronously
});
