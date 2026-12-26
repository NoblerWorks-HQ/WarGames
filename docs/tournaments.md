# Tournaments and leaderboard

[Back to the README](../README.md)

## Tournaments

Compare models head to head without the UI:

```bash
npm run tournament -- --lineup gemini,openai,anthropic --rounds 2 --budget 5
npm run tournament -- --lineup anthropic:claude-sonnet-5,anthropic:claude-opus-5,gemini --max-turns 10 --dry-run
```

- **Lineup**: exactly three entrants, `provider` or `provider:model`. The same model may appear twice for self-play.
- **Fair seating**: each round plays every scenario three times, rotating the lineup so every model sits in every seat once, and all games in a round share one dice seed. The default map's seat advantage then washes out, and the results table shows it as a seat win rate.
- **Scenarios**: `--scenarios default,mirror` (the default plays both).
- **World events and secret objectives** follow the round's seed, so every rotation gets the same ones in the same seats. `--no-wildcards` turns them off. The mirror map never has them.
- **Budget**: `--budget` (USD, default 5) stops before any new turn once the estimated spend reaches it, so the last turn can go slightly over. A model with no known price would spend unchecked, so the run refuses unless you set its price env vars or pass `--allow-unpriced`.
- **Resume**: games are saved after every turn to `games/tournaments/<id>/`. Re-run with the same `--id` (and a higher `--budget`) to carry on where it stopped.
- **Output**: `results.md` and `results.json`, with win rate, draws, average score and rank, valid-order rate, forfeits, betrayals, nukes, latency and cost per model, then breakdowns by scenario and by seat. The narrator is off unless you pass `--narrate`, and `STRUCTURED_OUTPUT` is honoured and recorded.
- **Valid orders** counts only orders that broke the rules. One that was good when given but spoiled by what happened earlier in the turn is listed as overtaken and not held against the model.
- `--only <game id>` plays one game of the schedule, so several can run side by side. Run once more without it at the end to write the combined results.
- `--dry-run` prints the schedule without calling any model. Each game takes the scenario's 20 turns unless you pass `--max-turns`.

A small tournament is noisy: one round is 6 games, so treat a gap of a win or two as a tie.

## Leaderboard

`npm run leaderboard` (or the **Leaderboard** button) rates every provider/model that has played, from all finished games in `games/` and `games/tournaments/*/`. Each three-way game counts as three head-to-head results: the winner beats both other seats, the other two are ordered by final score, and an exact tie is a draw. Ratings start at 1500 with K=32 per game, applied oldest game first. Games where one model played every seat are skipped, and a model never plays itself for rating. The command also writes `games/leaderboard.md` and `.json`.

Elo from a handful of games is mostly noise. Check the game count, and prefer tournament games, which rotate seats so the map's built-in advantages wash out.
