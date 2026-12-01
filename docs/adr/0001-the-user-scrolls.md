# The user scrolls; the tool never browses

LinkedIn has no API for your own feed, and an automated browser that walks the feed or visits ~300 profiles looks like scraping and puts the account at risk. So the watcher only listens: it records feed items as they render while the user scrolls their own feed at their own pace. Claude (or the user, pasting `scripts/watcher.js` by hand) adds the watcher to one tab and never navigates, scrolls or clicks on the user's behalf.

## Considered Options

- **Visit each connection's activity page.** Full coverage, but hundreds of profile visits a day from one account. Rejected for account risk.
- **Let Claude scroll the feed.** Same data as the user scrolling, but automated activity on the account. Rejected for the same reason.

## Consequences

Coverage is whatever the feed chose to show that day. A connection who posts but never reaches the user's feed is missing, and that's accepted.
