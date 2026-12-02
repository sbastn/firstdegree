// Records the launch video, frame by frame, from launch/scene.html.
//
//   node launch/record.mjs                 the MP4, plus the README screenshots
//   node launch/record.mjs --screens       only the README screenshots (By type and Timeline)
//   node launch/record.mjs --stills 3,12   only PNG frames at those seconds, to check a scene
//
// Needs Node 22+, ffmpeg and Google Chrome (or CHROME=/path/to/chrome). No packages.
// The scene steps through time itself, so every recording comes out the same.
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { viewerData } from "./data.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const OUT = join(HERE, "out");
const FPS = 30;
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const stillsArg = process.argv.indexOf("--stills");
const STILLS = stillsArg > 0 ? process.argv[stillsArg + 1].split(",").map(Number) : null;
const SCREENS_ONLY = process.argv.includes("--screens");
// The README screenshots: the viewer's two main views, on the same made-up people as the video.
const SCREENS = [["type", "by-type"], ["timeline", "timeline"]];

// 1. A folder with the real viewer, the scene and the made-up data, served over http.
const site = mkdtempSync(join(tmpdir(), "fd-launch-"));
cpSync(join(ROOT, "index.html"), join(site, "index.html"));
for (const f of ["viewer.css", "viewer.js"]) cpSync(join(ROOT, "extension", f), join(site, "extension", f));
for (const f of ["scene.html", "data.mjs", "media"]) cpSync(join(HERE, f), join(site, f), { recursive: true });
writeFileSync(join(site, "data.json"), JSON.stringify(viewerData()));
const TYPES = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const server = createServer((req, res) => {
  const file = join(site, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(site) || !existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(readFileSync(file));
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;
const url = `${origin}/scene.html`;

// 2. Headless Chrome, driven over the DevTools protocol.
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${join(site, "profile")}`, "--hide-scrollbars",
  "--no-first-run", "--no-default-browser-check", "--mute-audio", "--force-color-profile=srgb", "--window-size=1080,1350", "about:blank"]);
const port = await new Promise((resolve, reject) => {
  let err = "";
  chrome.stderr.on("data", d => { err += d; const m = err.match(/DevTools listening on ws:\/\/[^:]+:(\d+)/); if (m) resolve(m[1]); });
  chrome.on("exit", () => reject(new Error("Chrome exited before it was ready. Set CHROME to its path.\n" + err)));
});
const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener("open", r, { once: true }));
let nextId = 0; const pending = new Map();
ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const cdp = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId; pending.set(id, m => m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result));
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async expression => {
  const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};

async function finish(code = 0) {
  try { ws.close(); } catch {}
  if (chrome.exitCode === null) { const exited = new Promise(r => chrome.once("exit", r)); chrome.kill(); await exited; }
  server.close();
  // Chrome's helpers can still be writing to the profile for a moment after it exits.
  try { rmSync(site, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {}
  process.exit(code);
}

// The viewer itself (index.html reads the made-up data.json), at a laptop size and 2x for sharp text.
async function screens() {
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 820, deviceScaleFactor: 2, mobile: false });
  for (const [view, name] of SCREENS) {
    await cdp("Page.navigate", { url: `${origin}/index.html#${view}` });
    for (let i = 0; !(await evaluate(`location.hash === "#${view}" && document.readyState === "complete" && !!document.querySelector("#main li") && [...document.images].every(i => i.complete)`).catch(() => false)); i++) {
      if (i > 100) throw new Error(`The ${view} view never rendered.`);
      await new Promise(r => setTimeout(r, 100));
    }
    const png = Buffer.from((await cdp("Page.captureScreenshot", { format: "png" })).data, "base64");
    writeFileSync(join(ROOT, "docs", `${name}.png`), png);
    console.log(`docs/${name}.png`);
  }
}

try {
  await cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }, { name: "prefers-color-scheme", value: "light" }] });
  await cdp("Page.enable");
  if (SCREENS_ONLY) { await screens(); await finish(); }
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1080, height: 1350, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.navigate", { url });
  for (let i = 0; !(await evaluate("!!window.scene").catch(() => false)); i++) {
    if (i > 100) throw new Error("The scene never loaded.");
    await new Promise(r => setTimeout(r, 100));
  }
  await evaluate("window.scene.ready.then(() => true)");
  const duration = await evaluate("scene.duration");
  const frame = async t => { await evaluate(`window.scene.render(${t})`); return Buffer.from((await cdp("Page.captureScreenshot", { format: "png" })).data, "base64"); };
  mkdirSync(OUT, { recursive: true });

  if (STILLS) {
    for (const s of STILLS) {
      writeFileSync(join(OUT, `still-${s}.png`), await frame(s));
      console.log(`launch/out/still-${s}.png`);
    }
    await finish();
  }

  const mp4 = join(OUT, "firstdegree-launch.mp4");
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-",
    "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4], { stdio: ["pipe", "inherit", "inherit"] });
  const total = Math.round(duration * FPS);
  for (let i = 0; i < total; i++) {
    const t = i / FPS, png = await frame(t);
    if (!ff.stdin.write(png)) await new Promise(r => ff.stdin.once("drain", r));
    if (i % FPS === 0) process.stdout.write(`\r${Math.round(t)}s of ${duration}s`);
  }
  ff.stdin.end();
  await new Promise((r, j) => ff.on("exit", c => c ? j(new Error("ffmpeg failed")) : r()));
  console.log(`\nlaunch/out/firstdegree-launch.mp4`);

  await screens();
  await finish();
} catch (e) {
  console.error(e.message);
  await finish(1);
}
