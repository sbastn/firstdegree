---
name: refresh-network
description: Daily firstdegree capture — watch the LinkedIn feed while the user scrolls, then merge it into the viewer.
disable-model-invocation: true
---

# Refresh network

The daily run for **firstdegree**: the user scrolls their own LinkedIn feed, a watcher records each item as it renders, the user's click on the page saves the capture, and you merge it into `data.json` for the viewer.

The user is the one browsing. You open one tab, add the watcher, and process what it saved. Profiles are never visited in bulk, and the download is always the user's own click on the "Done doomscrolling" button, so it needs no approval from you.

## Steps

0. **Find the repo.** The repo root is three levels above this skill's folder, after resolving symlinks: `cd "$(dirname "$(readlink -f <this skill's base directory>/SKILL.md)")/../../.." && pwd`. Every path below is relative to it. If `config.json` is missing there, stop and ask the user for their name as LinkedIn shows it, then write `{"me": ["<name>"]}` to `config.json`. Done when `config.json` exists.

1. **Clear leftovers.** If `~/Downloads/firstdegree-capture-*.json` already exists, it's an earlier run nobody processed: run step 5 on it first. Done when no capture is waiting in Downloads.

2. **Open the feed.** Load the Claude in Chrome tools in one ToolSearch (`tabs_context_mcp`, `tabs_create_mcp`, `navigate`, `javascript_tool`, `computer`, `tabs_close_mcp`), call `tabs_context_mcp` with `createIfEmpty: true`, and navigate that tab to `https://www.linkedin.com/feed/`. Done when the tab title contains "Feed | LinkedIn". A sign-in or checkpoint page means stop and ask the user to handle it in Chrome.

3. **Add the watcher.** Read `scripts/watcher.js` and send everything from the `(() => {` line to the end through `javascript_tool`, prefixed with `await new Promise(r => setTimeout(r, 2500));` so the feed has rendered. Done when it returns `watching: N items so far` with N ≥ 1 and a `#fd-done` button exists on the page. Zero items means LinkedIn changed its markup: see *When the watcher breaks*.

4. **Hand over and wait.** Tell the user, briefly: scroll the LinkedIn tab in the Claude tab group to the end of the feed, don't reload, then click **Done doomscrolling** at the bottom center. Start a background wait so their click is enough:

   ```bash
   until ls ~/Downloads/firstdegree-capture-*.json >/dev/null 2>&1; do sleep 5; done; sleep 2
   ```

   (Bash with `run_in_background: true`.) End your turn. Continue when the wait finishes or the user says they're done.

5. **Ingest.** From the repo root, run `python3 -I scripts/ingest_latest.py`. It moves the newest capture into `captures/`, merges it into `data.json`, and prints the run's numbers. Done when it prints the "came from your people" line.

6. **Show it.** Close the LinkedIn tab you opened. Open the viewer in the built-in browser at `http://localhost:4600/#type`: start the `firstdegree` preview config if the session's `.claude/launch.json` has one, otherwise run `python3 -m http.server 4600 -d <repo root>` in the background. Done when the Stats view (`#stats`) lists the new capture at the top of its Captures table.

7. **Report** in a few lines: items captured, the share from the user's people (and how it compares with earlier entries in `data.json`'s `runs`), promoted and outside-network counts, the quality line, the avatars and post images lines (failed downloads usually mean the image links expired before ingest ran). Any item from their people without a link, or a comment without text, is a watcher bug, not a quiet feed: name it and offer to fix it.

## When the watcher breaks

The watcher reads text, not class names, because LinkedIn's feed markup is obfuscated. What it relies on:

- Feed items are `main [role="listitem"]` whose text starts with "Feed post".
- Line 2 is either a social-action header ("Name commented", "Name likes this", "Name reposted"), a label ("Suggested", "Promoted"), or the author.
- The author line sits right before a degree badge line (`• 1st`, `• 2nd`, `• 3rd+`); timestamps look like `17h`, `1w`, or `(edited) 5d`.
- Each post's link comes from its reaction button's binding in the React props (`…ReactionStateBindingKey…`), found breadth-first while skipping `children`. A link claimed by two items is dropped.

To diagnose, print one item's lines with `li.innerText.split('\n')` and compare them against these assumptions. Fix `scripts/watcher.js`, re-inject, and tell the user what changed. Verify any link fix by opening two or three captured links and checking the author matches.

## Files

- `scripts/watcher.js`: the in-page watcher and the button.
- `scripts/ingest_latest.py` → `scripts/build_data.py` → `scripts/fetch_images.py`: sort items into the user's people and noise (one person per name in grouped headers like "A and B like this"), de-duplicate, append a `runs` entry, then save profile photos and post images (they expire, so this runs at ingest).
- `config.json`, `captures/`, `data.json`, `avatars/` and `media/`: the user's real data, gitignored. Keep them out of commits.
