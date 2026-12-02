# The capture leaves the page through the user's click

Superseded by [0005](0005-the-extension-carries-the-capture.md): the extension now receives the capture directly. The user's click still ends the session.

The watcher's data has to get from the LinkedIn tab to disk. Reading it back through Claude in Chrome's `javascript_tool` truncates long strings, and writing to the clipboard hangs. A download the page starts on its own works, but it's a file download Claude would have to ask approval for on every run. So the watcher adds a **Done doomscrolling** button, and the user's click saves `firstdegree-capture-*.json` to `~/Downloads`. The click also marks the end of the session: the user decides when the capture is complete and when their data leaves the page.

## Consequences

`ingest_latest.py` picks up the newest capture from `~/Downloads`, and `/refresh-network` waits for that file to appear instead of polling the page.
