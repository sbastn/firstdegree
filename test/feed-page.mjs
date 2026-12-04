// Runs the real extension/watcher.js over fixture items in Node, with just enough of a
// page for it: a document whose feed items have innerText, links, images and post links.
// No React data, so a post's link comes only from the link in the item (fixture `urn`).
import { readFileSync } from "node:fs";
import vm from "node:vm";

const WATCHER = readFileSync(new URL("../extension/watcher.js", import.meta.url), "utf8");

function element() {
  return {
    style: {}, hidden: false, textContent: "",
    append() {}, replaceChildren() {}, addEventListener() {}, remove() {},
    getBoundingClientRect: () => ({ left: 0, width: 0 }),
  };
}

function listItem({ lines, links = [], images = [], urn }) {
  const anchors = links.map(l => ({ innerText: l.text, href: l.href, getAttribute: () => null }));
  const imgs = images.map(i => ({
    alt: i.alt || "", src: i.src, currentSrc: i.src, closest: () => null,
    getBoundingClientRect: () => ({ width: i.width ?? 48 }),
  }));
  const post = urn ? [{ href: `https://www.linkedin.com/feed/update/${urn}/` }] : [];
  return {
    innerText: lines.join("\n"),
    getBoundingClientRect: () => ({ left: 0, width: 555 }),
    querySelector: () => null,
    querySelectorAll(sel) {
      if (sel === 'a[href*="/in/"], a[href*="/company/"]') return anchors.filter(a => /\/(in|company)\//.test(a.href));
      if (sel === 'a[href*="/feed/update/urn"]') return post;
      if (sel === "img") return imgs;
      if (sel === "video, .vjs-poster") return [];
      throw new Error(`the fake page doesn't know the selector ${sel}`);
    },
  };
}

/** Scroll past these feed items and click the button: returns the watcher's capture. */
export function captureFeed(items) {
  const lis = items.map(listItem);
  const page = {
    document: {
      querySelectorAll: sel => (sel === 'main [role="listitem"]' ? lis : []),
      querySelector: sel => (sel === 'main [role="listitem"]' ? lis[0] ?? null : sel === "main" ? {} : null),
      createElement: element,
      body: { appendChild() {} },
    },
    location: { origin: "https://www.linkedin.com" },
    addEventListener() {}, removeEventListener() {}, postMessage() {},
    getComputedStyle: () => ({ backgroundImage: "none" }),
    MutationObserver: class { observe() {} disconnect() {} },
    setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {},
  };
  page.window = page;
  vm.runInContext(WATCHER, vm.createContext(page));
  const cap = page.__fd.capture();
  page.__fd.stop();
  return JSON.parse(JSON.stringify(cap)); // out of the page's realm, so deepStrictEqual compares plain values
}
