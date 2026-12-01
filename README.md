# firstdegree

A quiet view of your LinkedIn feed: only posts, comments and reactions from your 1st-degree connections and the people you follow. Promoted and suggested posts, and anything from outside your network, are left out.

You scroll your own feed. A watcher script records each item as it appears on screen, and the viewer shows what it kept. Nothing visits profiles on your behalf.

## Setup

1. Copy the example config and put in your name as LinkedIn shows it:

   ```bash
   cp config.example.json config.json
   ```

   ```json
   { "me": ["Your Name"] }
   ```

   This keeps your own posts and reactions out of your network. If LinkedIn shows your name in more than one way, list each one. The scripts stop and tell you what to do if this file is missing.

2. You need Python 3. There's nothing to install.

## Capture your feed

1. Open `https://www.linkedin.com/feed/` in Chrome.
2. Open the DevTools console, paste the contents of `scripts/watcher.js`, and press Enter. A **Done doomscrolling** button appears at the bottom of the page.
3. Scroll the feed as far as you like without reloading, then click **Done doomscrolling**. That saves a `firstdegree-capture-*.json` file to `~/Downloads`.
4. Merge the capture into your data:

   ```bash
   python3 -I scripts/ingest_latest.py
   ```

   This moves the capture into `captures/` and updates `data.json`. It also saves profile photos and post images right away, because LinkedIn's image links expire.

## View it

```bash
python3 -m http.server 4600
```

Then open http://localhost:4600. Without a `data.json`, the viewer shows `sample.json`, a made-up network.

## Your data stays local

`config.json`, `captures/`, `data.json`, `avatars/` and `media/` hold your real data and are gitignored. Keep them out of commits.
