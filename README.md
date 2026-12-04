# firstdegree

A quiet view of your LinkedIn feed: only posts, comments and reactions from your 1st-degree connections and the people you follow. Promoted and suggested posts, and anything from outside your network, are left out.

![The viewer's By type view: your people's posts, comments and reactions in three columns](docs/by-type.png)

![The viewer's Timeline view: the same items in one list, newest first, with post images](docs/timeline.png)

It's a personal tool that reads only what your own browser shows you while you scroll. A Chrome extension records each feed item as it appears on screen, and its viewer shows what it kept. Nothing visits profiles or browses on your behalf, and your data never leaves your browser.

## Install

1. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
2. Click **Load unpacked** and choose this repo's `extension/` folder.
3. Pin **1st degree** to the toolbar, click it, and enter your name as LinkedIn shows it. This keeps your own posts and reactions out of your network. If LinkedIn shows your name in more than one way, separate them with commas.

## Update

1. Get the new code, for example with `git pull`.
2. Open `chrome://extensions` and click the reload icon on the **1st degree** card.
3. Reload any open LinkedIn tabs so they pick up the new version.

Reloading keeps your data. Don't remove the extension and load it again, because removing it deletes everything it has stored.

## Capture your feed

1. Click **1st degree** in the toolbar, then **Capture**. Your feed opens in a new tab.
2. Scroll as far as you like without reloading. The **Open 1st degree** button at the bottom counts what it has seen, and how much of it is from your network.
3. Click **Open 1st degree**. The viewer opens in the next tab with the new items, then saves profile photos and post images in the background, because LinkedIn's image links expire.

Click **Open 1st degree** in the toolbar to see your network any time.

## Your data stays in your browser

Everything is stored in the extension, in this Chrome profile: the merged network, every raw capture and the saved images. Removing the extension deletes it, so use **Export backup** at the bottom of Stats now and then. **Import backup** restores one.

Backups (`firstdegree-backup-*.json`) hold other people's names, photos and posts, so keep them out of commits; they're gitignored here.

## Tests

```bash
node --test
```

Needs Node 22 or later and nothing installed. The tests run the real `extension/watcher.js` over made-up feed items in `fixtures/feed.mjs`, one for each shape of post, then run `extension/merge.js` over what it read. When LinkedIn changes its feed, see [docs/when-linkedin-changes.md](docs/when-linkedin-changes.md).

One test also loads the extension into a headless Google Chrome and goes through a whole capture against a fake feed served on your machine: it sets your name, clicks **Capture** and **Open 1st degree**, and checks what the viewer saves and shows. Chrome is told that `www.linkedin.com` and `*.licdn.com` are the fake site and that every other host doesn't exist, so the test never reaches LinkedIn. It needs `openssl` for a throwaway certificate, and it's skipped when Chrome isn't installed; set `CHROME=/path/to/chrome` if it's somewhere else.
