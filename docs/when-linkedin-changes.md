# When LinkedIn changes its feed

The watcher (`extension/watcher.js`) reads text, not class names, because LinkedIn's feed markup is obfuscated. If the **Open 1st degree** button stays at 0 of 0, or your people's items come back without links, one of these has changed:

- Feed items are `main [role="listitem"]` whose text starts with "Feed post".
- Line 2 is a social-action header ("Name commented", "Name likes this", "Name reposted"), a label ("Suggested", "Promoted"), or the author.
- The author line sits right before a degree badge line (`• 1st`, `• 2nd`, `• 3rd+`); timestamps look like `17h`, `1w`, or `(edited) 5d`.
- A repost with thoughts has no header: after the reposter's text comes the original's author, its badge, a headline and a time, then its text, all before the first `Like`.
- Each post's link comes from its reaction button's binding in the React props (`…ReactionStateBindingKey…`). React can attach it after the item renders, so items without one are looked at again on every scan. A link claimed by two different posts (by actor, action, author and first line of text) is dropped.
- The reactions count reads `190 reactions` or `Antonio Elena and 190 others reacted`; either ends the post text.

Print one item's lines with `li.innerText.split('\n')` in the feed tab's console and compare them with these. Add the new shape to `fixtures/feed.mjs`, with every name and word replaced by made-up ones (ADR 0004), and check the fix with `node --test`. After changing the watcher, click the reload icon on the extension's card in `chrome://extensions`.
