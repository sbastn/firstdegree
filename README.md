# firstdegree

A quiet view of your LinkedIn feed: only posts, comments and reactions from your 1st-degree connections and the people you follow. Promoted and suggested posts, and anything from outside your network, are left out.

![Searching the viewer for "design system": the posts and comments that mention it stay, with the words highlighted](docs/demo.gif)

It's a personal tool that reads only what your own browser shows you while you scroll. A watcher script records each feed item as it appears on screen, and the viewer shows what it kept. Nothing visits profiles or browses on your behalf, and your data never leaves your machine.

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

### With Claude Code

The repo includes a `/refresh-network` skill that runs the whole capture with you. Open Claude Code in this folder, with the [Claude in Chrome](https://claude.com/chrome) extension connected, and type `/refresh-network`. Claude opens your feed and adds the watcher. You scroll and click **Done doomscrolling**, and Claude merges the capture and opens the viewer. If `config.json` is missing, Claude asks for your name first.

### By hand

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

## The demo video

`launch/` films the real viewer on made-up people: a fake feed, the capture, the sorting, the viewer and a search. To record it again:

```bash
node launch/record.mjs
```

It needs Node 22 or later, ffmpeg and Google Chrome, and nothing else to install. It writes the MP4 to `launch/out/` and refreshes `docs/demo.gif` and `docs/demo.png`. Run `node launch/record.mjs --stills 5,18` to save single frames instead.

## Why it works this way

The main design decisions and their reasons are in [`docs/adr/`](docs/adr/):

1. [The user scrolls; the tool never browses](docs/adr/0001-the-user-scrolls.md)
2. [The capture leaves the page through the user's click](docs/adr/0002-the-download-is-the-users-click.md)
3. [Reactions and comments are dated by when they were captured](docs/adr/0003-reactions-use-capture-time.md)
4. [Only synthetic people appear in public](docs/adr/0004-sample-data-only-in-public.md)
