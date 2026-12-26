# Architecture

[Back to the README](../README.md)

- **Frontend**: Vite + TypeScript + Leaflet map with territory overlays, combat effects, and game summary
- **Backend**: Express server (port 3001) with game engine and AI provider abstraction
- **AI**: Direct API calls to Gemini, OpenAI, or Anthropic (no agent framework - just raw API)
- **State**: The server holds a single `GameEngine` instance (`server/index.ts`) and autosaves it after every turn (`server/saves.ts`, `SaveStore`: written beside the target then renamed, so a crash never leaves half a save). Saved games can be listed and loaded back.

## Project Structure

```
server/
  index.ts          - Express server setup, dotenv loading, API routes
  ai-provider.ts    - Multi-provider abstraction (Gemini/OpenAI/Anthropic)
  ai.ts             - High-level AI functions (getFactionOrders, getNarrative)
  engine.ts         - Game engine, turn resolution, combat, diplomacy
  types.ts          - TypeScript interfaces for game state, orders, events
  saves.ts          - Saved games (games/<id>.json), written after every turn
  actions.ts        - Every order: cost, fields, tech needed (prompt, reply schema and order form read it)
  wildcards.ts      - World events and secret objectives
  human.ts          - Checks orders sent by a person
  score.ts          - The end-of-game score formula
  scorecard.ts      - Per-seat results of one game
  tournament.ts     - Tournament schedule, runner and results (CLI: tournament-cli.ts)
  leaderboard.ts    - Elo across saved games (CLI: leaderboard-cli.ts)
  recap.ts          - Self-contained HTML recap of a game
  pricing.ts, usage.ts - Token and cost estimates
src/
  main.ts           - Frontend entry point (controls, load, replay, leaderboard)
  setup.ts          - New game screen
  orders.ts         - Order panel when you play a seat
  clipmaker.ts, clipplan.ts - Turn clips and stills, drawn and recorded in the browser
  warroom.ts        - War Room view
  flatmap.ts        - Leaflet map rendering, territory overlays, UI
  effects/          - Map and screen animations (impacts, per-territory effects)
  style.css         - Styles
game/
  factions/         - Faction persona markdown files
  initial-world.json - Starting game state and map configuration
  scenarios/        - Other starting positions (a .json of what differs + a persona note)
  rules.md          - Full game rules (map, resources, units, combat, victory)
  tech-tree.json    - Research tracks, costs and effects
```

## Game Engine

`server/engine.ts` runs the turn loop:

1. Every 4th turn, a world event strikes (`server/wildcards.ts`)
2. Build a briefing for each faction (visible territories, resources, units, valid actions)
3. Call `getFactionOrders()` in parallel for every faction still standing
4. Parse JSON responses, resolve orders (movement, combat, research, diplomacy, nukes, etc.)
5. Call `getNarrative()` for a dramatic news-style recap
6. Store turn history, broadcast state to clients via polling

When a person holds a seat, step 3 waits for `POST /api/orders`, and every read endpoint goes through `viewFor()`, which removes what that seat is not allowed to know until the game ends.

## Nuclear exchange

How nukes resolve in `server/engine.ts`:

0. **Starting point** - everyone starts level with nuclear 1 and a handful of warheads (NATO 2, Russia 2, China 1), so nobody can retaliate at first and the arms race is part of the game.
1. **Research** - the `nuclear` track has three levels, costing 5/8/10 knowledge plus 3/5/8 uranium.
2. **Build** (`build_nuke`, needs nuclear 1) - a warhead costs 10 gold + 5 uranium, or 8 gold + 3 uranium from nuclear 2. At nuclear 3, every warhead you build also costs each other faction 5 influence (deterrence).
3. **Launch** (`nuke`, needs a warhead in stock) - below nuclear 2 the target must be adjacent to a territory you own; from nuclear 2 (ICBMs) any territory is in range. You cannot nuke your own territory.
4. **Effect** - every unit in the target territory is destroyed, whoever owns it. The territory loses its fortification, becomes unowned, and its resource yield is wiped for the next 5 turns (fallout). After that the yield comes back to whoever holds it. A land captured during fallout pays nothing until it clears, and a second strike restarts the clock. Briefings show `falloutClearsOnTurn`.
5. **Second strike** - if the territory belonged to a faction with nuclear 3 and at least one warhead, that faction automatically fires one back at a random territory the attacker owns, with the same effect. Range is not checked for the retaliation, and a retaliation does not trigger another one.

Orders resolve one faction at a time, and the faction that goes first rotates every turn (NATO on turn 1, Russia on turn 2, China on turn 3, ...). A strike lands before any faction resolving after it that turn. You can't nuke an ally's territory without breaking the alliance first.
