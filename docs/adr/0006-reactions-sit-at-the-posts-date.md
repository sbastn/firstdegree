# Reactions sit at their post's date

Dating reactions by capture ([0003](0003-reactions-use-capture-time.md)) showed a time next to each one that read as when the reaction happened, which it isn't: a like could have happened hours or days before the capture. People asleep in another time zone seemed to be liking posts at the time of the capture. LinkedIn has no time for a reaction anywhere on the page, including the data behind each feed item.

So the viewer places a reaction at its post's date, shows no time next to it, and says the post's age in its line ("liked Dan's post from 2 weeks ago"). Every item in the timeline now sits at a time it shows.

## Consequences

A like seen today on a post from three weeks ago sits three weeks down the timeline. To keep recent activity visible, items first seen in the latest capture are labeled "new", whatever their date.

Reactions inherit the post's rough date: "1w" can mean 7 to 13 days (#4).

The stored data doesn't change: a reaction's `date` is still its capture date, next to `postDate` and `firstSeen`. Only the viewer places it differently.

Boosted posts show "Promoted by …" where the post's age would be. Their date comes from the post's link instead: a LinkedIn post id's top bits are its creation time in milliseconds (`id >> 22`).
