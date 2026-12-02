# The extension carries the capture

Capturing used to take four steps: paste the watcher into the DevTools console (or have Claude in Chrome do it), click **Done doomscrolling** to download a file, run a Python script to merge it, then start a local server to view it. A Chrome extension does all of it: **Capture** opens the feed and adds the watcher, the user's click hands the capture to the extension, and the extension merges it, saves the images and opens its own viewer.

The watcher runs in the page's own world, because it reads React's props for post links, and hands the capture to a small isolated-world script (`bridge.js`) that can reach the extension. The merge and image saving moved from Python to JavaScript, checked against the Python output on real captures before the scripts were removed. The data lives in the extension's IndexedDB, in the same shape as the old `data.json`.

## Considered Options

- **A desktop app that drives Chrome.** Getting a script into the user's own Chrome needs the DevTools Protocol, which Chrome no longer allows on the default profile, and it leaves a debugger attached to the LinkedIn tab: the automation footprint [0001](0001-the-user-scrolls.md) avoids.
- **The extension adds the watcher, the scripts do the rest.** Keeps the files on disk, but still needs a terminal and a server for every capture.

## Consequences

The network lives in one Chrome profile. Removing the extension or clearing its data deletes it, so Stats offers **Export backup** and **Import backup**. The extension is loaded unpacked, with Developer mode on. `index.html` still runs the same viewer from a folder, which `launch/record.mjs` uses to film it on made-up data.
