# Only synthetic people appear in public

The captures hold other people's names, photos, posts and comments, and none of them agreed to be in a public demo or repo. So real data stays on the user's machine: the extension keeps it in the browser profile, and the files that can hold it here (`firstdegree-backup-*.json`, and the older `config.json`, `captures/`, `data.json`, `avatars/` and `media/`) are gitignored. Anything public, such as the launch video and the README screenshots, uses a made-up network from `launch/data.mjs`.
