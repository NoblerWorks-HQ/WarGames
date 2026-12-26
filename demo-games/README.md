Saved games for the demos. No AI is called to show them.

- **Static replay** (`npm run build:demo`, published at <https://wargames.noblerworks.com/play/>): every game here is listed, and the page opens the game named in `featured.txt` (else the newest finished one) and plays its replay. Each finished game also gets its own page at `/play/<id>/` and counts towards <https://wargames.noblerworks.com/results/>. Game ids must be plain file names (letters, digits, `-`, `_`), so copy game files in flat, not in a `tournaments/` folder.
- **Share image**: `<id>.jpg` (1280x720) beside a game is its link preview. Make one with CLIP > STILL IMAGE in the replay. Without it, the page uses the site's general image.
- **Read-only server** (`Dockerfile`, `READ_ONLY=1`): opens the newest finished game. Tournament folders can be copied whole into `demo-games/tournaments/` for this one.

The current games are a one-round tournament between three Claude models (Opus, Sonnet, Haiku), recorded on 2026-12-26 with the `claude-code` provider and narrator: three games on the default map, with world events and secret objectives, and three on the level mirror start. Each model plays each seat once per map.
