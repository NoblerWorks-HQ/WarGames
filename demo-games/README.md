Saved games for the demos. No AI is called to show them.

- **Static replay** (`npm run build:demo`, published at <https://wargames.noblerworks.com/play/>): every game here is listed, and the page opens the game named in `featured.txt` (else the newest finished one) and plays its replay. Game ids must be plain file names (letters, digits, `-`, `_`), so copy game files in flat, not in a `tournaments/` folder.
- **Read-only server** (`Dockerfile`, `READ_ONLY=1`): opens the newest finished game. Tournament folders can be copied whole into `demo-games/tournaments/` for this one.

The current games are round 1 of a tournament between three Claude models (Opus, Sonnet, Haiku), recorded 2026-12-04 with the `claude-code` provider.
