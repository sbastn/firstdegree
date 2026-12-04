// End to end: the unpacked extension in a headless Chrome, against the fake feed in
// fake-linkedin.mjs. Set your name in the popup, click Capture, let the watcher read the
// feed, click Open 1st degree, and check what the viewer stored and shows.
//
// Needs Google Chrome (or CHROME=/path/to/chrome) and openssl; skipped without Chrome.
// Chrome loads the extension over the DevTools protocol, because branded Chrome
// ignores --load-extension. Every host but the fake site resolves to nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { fakeLinkedIn } from "./fake-linkedin.mjs";
import { captureFeed } from "./feed-page.mjs";
import { feed, ME } from "../fixtures/feed.mjs";
import { merge } from "../extension/merge.js";

const EXTENSION = fileURLToPath(new URL("../extension", import.meta.url));
const CHROME = [process.env.CHROME ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium",
].find(p => p && existsSync(p));

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(what, fn, ms = 20000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(200);
  }
}

// Chrome over --remote-debugging-pipe: JSON messages ending in a NUL byte, on fds 3 and 4.
function launch(port) {
  const profile = mkdtempSync(join(tmpdir(), "fd-chrome-"));
  const chrome = spawn(CHROME, [
    "--headless=new", "--remote-debugging-pipe", "--enable-unsafe-extension-debugging",
    `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-sync",
    `--host-resolver-rules=MAP www.linkedin.com 127.0.0.1:${port}, MAP *.licdn.com 127.0.0.1:${port}, MAP * ~NOTFOUND`,
    "--ignore-certificate-errors", "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
  let buf = "", id = 0, gone = null;
  const pending = new Map();
  // Chrome failing to start, or quitting mid-test, fails every call still waiting.
  const fail = err => { gone = err; for (const settle of pending.values()) settle({ error: { message: err.message } }); pending.clear(); };
  chrome.on("error", fail);
  chrome.on("exit", code => fail(new Error(`Chrome exited (${code})`)));
  chrome.stdio[4].on("data", d => {
    buf += d;
    for (let i; (i = buf.indexOf("\0")) >= 0; buf = buf.slice(i + 1)) {
      const m = JSON.parse(buf.slice(0, i));
      if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    }
  });
  const cdp = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    if (gone) return reject(gone);
    pending.set(++id, m => m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result));
    chrome.stdio[3].write(JSON.stringify({ id, method, params, ...(sessionId && { sessionId }) }) + "\0");
  });
  const close = async () => {
    if (chrome.exitCode === null && !gone) {
      const exited = new Promise(r => chrome.once("exit", r));
      chrome.kill();
      await exited;
    }
    rmSync(profile, { recursive: true, force: true });
  };
  return { cdp, close };
}

test("capture the fake feed with the extension and see your people in the viewer", { skip: !CHROME && "no Chrome found; set CHROME", timeout: 90000 }, async () => {
  const site = await fakeLinkedIn(feed);
  const { cdp, close } = launch(site.port);
  try {
    // A page the test can drive: attach to the first tab whose URL matches.
    const tab = async (what, match) => {
      const { targetId } = await until(what, async () =>
        (await cdp("Target.getTargets")).targetInfos.find(t => t.type === "page" && match(t.url)));
      const { sessionId } = await cdp("Target.attachToTarget", { targetId, flatten: true });
      const js = async expression => {
        const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
        if (r.exceptionDetails) throw new Error(`${what}: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
        return r.result.value;
      };
      return js;
    };

    const { id } = await cdp("Extensions.loadUnpacked", { path: EXTENSION });
    const ext = `chrome-extension://${id}/`;

    // 1. The popup asks for your name first.
    await cdp("Target.createTarget", { url: ext + "popup.html" });
    const popup = await tab("the popup", u => u === ext + "popup.html");
    await until("the name form", () => popup(`document.querySelector("#who")?.hidden === false`));
    await popup(`document.querySelector("#me").value = ${JSON.stringify(ME)}; document.querySelector("#who").requestSubmit()`);
    await until("the Capture button", () => popup(`document.querySelector("#ready")?.hidden === false`));
    await popup(`document.querySelector("#capture").click()`);

    // 2. Capture opens the feed and adds the watcher, whose button counts what it read.
    const page = await tab("the feed", u => u.startsWith("https://www.linkedin.com/feed/"));
    const label = await until("the watcher's button", () => page(`document.querySelector("#fd-done")?.textContent`));
    assert.equal(label, `Open 1st degree · 10 of ${feed.length} from your network`);

    // 3. Its click hands the capture to the extension, which opens the viewer to merge it.
    await page(`document.querySelector("#fd-done").click()`);
    const viewer = await tab("the viewer", u => u === ext + "viewer.html");
    const stored = await until("the merge and the image saving", () => viewer(`(async () => {
      const store = await import(${JSON.stringify(ext + "store.js")});
      const data = await store.get("kv", "data");
      if (!data || data.imagesPending || (await store.keys("pending")).length) return null;
      return { data, captures: (await store.keys("captures")).length, images: await store.keys("images") };
    })()`), 30000);

    // What the extension stored is what merge.js makes of the watcher's reading in Node.
    const expected = merge(null, captureFeed(feed), ME).data;
    const counts = d => Object.fromEntries(d.people.map(p => [p.name, [p.relation, p.posts.length, p.reactions.length, p.comments.length]]));
    assert.deepEqual(counts(stored.data), counts(expected));
    assert.equal(stored.captures, 1);
    assert.equal(stored.data.runs[0].total, feed.length);
    // Every profile photo and the one post image were saved from the fake image host.
    assert.equal(stored.images.filter(k => k.startsWith("avatars/")).length, expected.people.length);
    assert.equal(stored.images.filter(k => k.startsWith("media/")).length, 1);

    // 4. The viewer shows them, and nobody else.
    const shown = await until("the viewer's people", () => viewer(`document.querySelector("#main")?.innerText`));
    for (const p of expected.people) assert.ok(shown.includes(p.name), `the viewer shows ${p.name}`);
    for (const name of [ME, "Rowan Hale", "Casey Moreau", "Brightwave Cloud", "other connection"]) {
      assert.ok(!shown.includes(name), `the viewer leaves out ${name}`);
    }

    // Nothing but the fake site was asked for anything.
    assert.ok(site.requests.every(r => /^(www\.linkedin\.com|[\w-]+\.licdn\.com)\//.test(r)), site.requests.join("\n"));
  } finally {
    await close();
    await site.close();
  }
});
