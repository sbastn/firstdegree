# Reactions and comments are dated by when they were captured

For reactions, superseded by [0006](0006-reactions-sit-at-the-posts-date.md). Comments without a time of their own still use the capture date.

The feed shows how old a post is ("3d"), but not when a connection liked or commented on it. Using the post's date would file a reaction from this morning under a post from last week, burying recent activity in the timeline. So reactions, and comments without a time of their own, are dated by the capture they appeared in. The post's own date is kept as `postDate`, and every item records `firstSeen`.

## Consequences

A reaction's date is when the user saw it, which can be hours or days after it happened. Re-ingesting a capture doesn't change dates, because items are de-duplicated and keep their first entry.
