// Runs in the LinkedIn tab's isolated world. The watcher runs in the page's own
// world (it reads React's data), where it can't reach the extension, so it posts
// the capture here and this hands it on.
if (!window.__fdBridge) {
  window.__fdBridge = true;
  addEventListener("message", async e => {
    if (e.source !== window || e.data?.source !== "firstdegree" || e.data.type !== "capture") return;
    const cap = e.data.capture;
    if (!cap || typeof cap.capturedAt !== "string" || !Array.isArray(cap.items)) return;
    let reply;
    try { reply = await chrome.runtime.sendMessage({ type: "capture", capture: cap }); }
    catch (err) { reply = { ok: false, error: String(err.message || err) }; }
    window.postMessage({ source: "firstdegree", type: "saved", ...reply }, location.origin);
  });
}
