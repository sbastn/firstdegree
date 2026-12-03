# When LinkedIn changes its feed

The watcher (`extension/watcher.js`) reads text, not class names, because LinkedIn's feed markup is obfuscated. If the **Open 1st degree** button stays at 0 of 0, or your people's items come back without links, one of these has changed:

- Feed items are `main [role="listitem"]` whose text starts with "Feed post".
- Line 2 is a social-action header ("Name commented", "Name likes this", "Name reposted"), a label ("Suggested", "Promoted"), or the author.
- The author line sits right before a degree badge line (`• 1st`, `• 2nd`, `• 3rd+`); timestamps look like `17h`, `1w`, or `(edited) 5d`.
- A repost with thoughts has no header: after the reposter's text comes the original's author, its badge, a headline and a time, then its text, all before the first `Like`.
- Each post's link comes from its reaction button's binding in the React props (`…ReactionStateBindingKey…`). A link claimed by two items is dropped.

Print one item's lines with `li.innerText.split('\n')` in the feed tab's console and compare them with these. After changing the watcher, click the reload icon on the extension's card in `chrome://extensions`.
