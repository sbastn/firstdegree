// A stand-in for LinkedIn, for the end-to-end test: serves the fixture feed at
// https://www.linkedin.com/feed/ and a placeholder for every image on *.licdn.com.
// Chrome is pointed here with --host-resolver-rules, so the test never reaches LinkedIn (ADR 0001).
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// One feed item as the watcher reads it: a line per block, profile links it finds by
// their label, images it finds by their alt text, and the post's own link.
// Links and images add no text, so the item's innerText is exactly the fixture's lines.
function itemHTML({ lines, links = [], images = [], urn }) {
  return `<div role="listitem">
    ${lines.map(l => `<div>${esc(l)}</div>`).join("")}
    ${links.map(l => `<a href="${esc(l.href)}" aria-label="${esc(l.text)}"></a>`).join("")}
    ${images.map(i => `<img src="${esc(i.src)}" alt="${esc(i.alt)}" width="${i.width ?? 48}" height="${i.width ?? 48}">`).join("")}
    ${urn ? `<a href="https://www.linkedin.com/feed/update/${urn}/"></a>` : ""}
  </div>`;
}

export function feedHTML(items) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Feed</title></head>
<body><main>${items.map(itemHTML).join("\n")}</main></body></html>`;
}

// A 1×1 PNG, for every profile photo and post image.
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

/** Starts the fake site on a free port. Returns { port, requests, close }. */
export async function fakeLinkedIn(items) {
  // A throwaway certificate: Chrome is started with --ignore-certificate-errors.
  const dir = mkdtempSync(join(tmpdir(), "fd-cert-"));
  const made = spawnSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=www.linkedin.com",
    "-keyout", join(dir, "key.pem"), "-out", join(dir, "cert.pem")], { stdio: "pipe" });
  if (made.status !== 0) throw new Error("openssl couldn't make a test certificate: " + made.stderr);
  const tls = { key: readFileSync(join(dir, "key.pem")), cert: readFileSync(join(dir, "cert.pem")) };
  rmSync(dir, { recursive: true, force: true });

  const html = feedHTML(items);
  const requests = [];
  const server = createServer(tls, (req, res) => {
    const host = req.headers.host || "";
    requests.push(`${host}${req.url}`);
    if (host === "www.linkedin.com" && req.url.startsWith("/feed/")) {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html);
    } else if (/\.licdn\.com$/.test(host)) {
      res.writeHead(200, { "content-type": "image/png", "access-control-allow-origin": "*" }).end(PIXEL);
    } else {
      res.writeHead(404).end();
    }
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  return { port: server.address().port, requests, close: () => new Promise(r => server.close(r)) };
}
