# firstdegree

A quiet view of your LinkedIn feed: only posts, comments and reactions from your 1st-degree connections and the people you follow. Promoted and suggested posts, and anything from outside your network, are left out.

![The viewer's By type view: your people's posts, comments and reactions in three columns](docs/by-type.png)

![The viewer's Timeline view: the same items in one list, newest first, with post images](docs/timeline.png)

It's a personal tool that reads only what your own browser shows you while you scroll. A Chrome extension records each feed item as it appears on screen, and its viewer shows what it kept. Nothing visits profiles or browses on your behalf, and your data never leaves your browser.

## Install

1. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
2. Click **Load unpacked** and choose this repo's `extension/` folder.
3. Pin **1st degree** to the toolbar, click it, and enter your name as LinkedIn shows it. This keeps your own posts and reactions out of your network. If LinkedIn shows your name in more than one way, separate them with commas.

## Capture your feed

1. Click **1st degree** in the toolbar, then **Capture**. Your feed opens in a new tab.
2. Scroll as far as you like without reloading. The **Done doomscrolling** button at the bottom counts what it has seen.
3. Click **Done doomscrolling**. The viewer opens in the next tab with the new items, then saves profile photos and post images in the background, because LinkedIn's image links expire.

Click **Open 1st degree** in the toolbar to see your network any time.

## Your data stays in your browser

Everything is stored in the extension, in this Chrome profile: the merged network, every raw capture and the saved images. Removing the extension deletes it, so use **Export backup** at the bottom of Stats now and then. **Import backup** restores one.

Backups (`firstdegree-backup-*.json`) hold other people's names, photos and posts, so keep them out of commits; they're gitignored here.

### Moving from the scripts

Captures made before the extension live in this folder (`data.json`, `captures/`, `avatars/`, `media/`, `config.json`). Pack them into a backup, then import it from the empty viewer or from Stats:

```bash
python3 -I scripts/export_backup.py
```

## The viewer without the extension

`index.html` runs the same viewer from a folder, reading `data.json`, or `sample.json` without one. `sample.json` is a made-up network, which is what the demo shows:

```bash
python3 -m http.server 4600
```

Then open http://localhost:4600.

## When LinkedIn changes its feed

The watcher (`extension/watcher.js`) reads text, not class names, because LinkedIn's feed markup is obfuscated. If **Done doomscrolling** stays at 0 items, or your people's items come back without links, one of these has changed:

- Feed items are `main [role="listitem"]` whose text starts with "Feed post".
- Line 2 is a social-action header ("Name commented", "Name likes this", "Name reposted"), a label ("Suggested", "Promoted"), or the author.
- The author line sits right before a degree badge line (`• 1st`, `• 2nd`, `• 3rd+`); timestamps look like `17h`, `1w`, or `(edited) 5d`.
- Each post's link comes from its reaction button's binding in the React props (`…ReactionStateBindingKey…`). A link claimed by two items is dropped.

Print one item's lines with `li.innerText.split('\n')` in the feed tab's console and compare them with these. After changing the watcher, click the reload icon on the extension's card in `chrome://extensions`.

## The demo video

`launch/` films the real viewer on made-up people: a fake feed, the capture, the sorting, the viewer and a search. To record it again:

```bash
node launch/record.mjs
```

It needs Node 22 or later, ffmpeg and Google Chrome, and nothing else to install. It writes the MP4 to `launch/out/` and refreshes the README screenshots, `docs/by-type.png` and `docs/timeline.png`. Run `node launch/record.mjs --screens` to refresh only the screenshots, or `node launch/record.mjs --stills 5,18` to save single video frames.

## Why it works this way

The main design decisions and their reasons are in [`docs/adr/`](docs/adr/):

1. [The user scrolls; the tool never browses](docs/adr/0001-the-user-scrolls.md)
2. [The capture leaves the page through the user's click](docs/adr/0002-the-download-is-the-users-click.md) (superseded by 5)
3. [Reactions and comments are dated by when they were captured](docs/adr/0003-reactions-use-capture-time.md)
4. [Only synthetic people appear in public](docs/adr/0004-sample-data-only-in-public.md)
5. [The extension carries the capture](docs/adr/0005-the-extension-carries-the-capture.md)
