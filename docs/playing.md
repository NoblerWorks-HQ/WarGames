# Controls and saved games

[Back to the README](../README.md)

| Control | What it does |
|---------|--------------|
| **New game** | Choose who plays each seat, the scenario, the number of turns (5-40), the speed, a dice seed, and whether world events and secret objectives are on. Shows the number of AI calls and a rough cost before you press Start |
| **Pause / Resume** | Suspend the turn timer without losing the game; a turn already in flight still finishes, and Resume plays the next turn at once |
| **Step** | Play exactly one turn, then stay paused (starts a game if none is running) |
| **Turn every Ns** | Seconds between turns, 5-60. Takes effect immediately |
| **Stop / Reset** | End the game / clear it |
| **War Room** | For any turn, side by side per leader: what they said in public, what they privately reasoned (including their notes to themselves), and what they ordered and how it resolved |
| **Seats** | Under New game: the server's default, a provider whose key is set, any other model as `provider:model` (e.g. `anthropic:claude-opus-5`), or **You**. Models are checked before the game starts, and recorded in the game |
| **Your move** | When you play a seat: your secret objective, messages and offers, and up to three orders built from what your briefing allows. The game waits for you. Rivals' stock, plans and orders show as `?` until the game ends |
| **Load game** | Pick a saved game. An unfinished one comes back paused, with its dice, memos and cost tally intact; Resume or Step carries on exactly as the original would have. A finished one shows its summary |
| **Replay** | From the game-over summary: step or play through a finished game turn by turn, with each turn's moves animated and its bulletin as a caption |
| **Clip** | In a replay: turns one turn into a short video, wide for X and YouTube or tall for TikTok and Shorts, or a still image. Made in your browser; nothing is uploaded. The menu suggests the turns worth sharing |
| **Copy link** | From the summary of a recorded game: a link that opens that game (`?game=<id>`) |
| **Share recap** | From the game-over summary: one self-contained HTML page (no scripts, no external requests) with the result, the models, the scorecard, a territory-control chart and every bulletin. Ready to email or put on any static host. Also `GET /api/recap?id=<game>` |
| **Leaderboard** | Elo per provider/model across every finished saved game, tournaments included. See [Leaderboard](tournaments.md#leaderboard) |
| **Cost** | Estimated API spend so far this game; hover for calls and tokens. Each faction panel shows its model and its own spend |

The same controls are HTTP endpoints: `POST /api/start`, `/api/pause`, `/api/resume`, `/api/step` (409 while a turn is in progress), `/api/interval` and `/api/stop`. When you play a seat, `GET /api/briefing` is your view of the turn and `POST /api/orders` answers it.

**Saved games and scorecard.** Every finished turn is written to `games/<id>.json` (git-ignored; set `GAMES_DIR` to move it). `GET /api/games` lists them and `POST /api/load {"id"}` loads one. `GET /api/scorecard` (also stored inside each save and shown when a game ends) gives per seat: provider and model, rank, score, valid-order rate, forfeits, betrayals, nukes, tokens, cost and average latency, which is what you need to compare providers.
