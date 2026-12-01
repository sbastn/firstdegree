# Only synthetic people appear in public

The captures hold other people's names, photos, posts and comments, and none of them agreed to be in a public demo or repo. So real data stays on the user's machine: `config.json`, `captures/`, `data.json`, `avatars/` and `media/` are gitignored. Anything public, such as the demo or screenshots for a case study, uses `sample.json`, a made-up network from `scripts/gen_sample.py`. The viewer falls back to it when there's no `data.json`.
