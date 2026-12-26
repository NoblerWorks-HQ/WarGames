# Configuration

[Back to the README](../README.md)

War Games supports three AI providers. Pick whichever you prefer - you only need one.

## Google Gemini (default, cheapest)

1. Get an API key at https://aistudio.google.com/apikey
2. Set in `.env`:
   ```
   AI_PROVIDER=gemini
   GEMINI_API_KEY=your-key-here
   ```

## OpenAI / ChatGPT

1. Get an API key at https://platform.openai.com/api-keys
2. Set in `.env`:
   ```
   AI_PROVIDER=openai
   OPENAI_API_KEY=your-key-here
   ```

## Anthropic / Claude

1. Get an API key at https://console.anthropic.com/settings/keys
2. Set in `.env`:
   ```
   AI_PROVIDER=anthropic
   ANTHROPIC_API_KEY=your-key-here
   ```

## Claude Code (no API key)

If you have [Claude Code](https://claude.com/claude-code) installed and signed in, the `claude-code` provider runs each turn through `claude -p` on your Claude subscription instead of a paid API key:
```
AI_PROVIDER=claude-code
CLAUDE_CODE_MODEL=sonnet        # or opus, haiku, or a full model id
```
Each call runs with no tools, no MCP servers, no settings files and no saved session, and `ANTHROPIC_API_KEY` is removed from its environment so it never falls back to API billing. Pin different models per seat with `claude-code:opus` style specs (seats menu or `--lineup`). Turns take a few seconds per faction. Usage counts against your plan's limits, and the cost column shows n/a.

## Mix and Match - Different AI per Faction

Want Claude commanding NATO while Gemini runs Russia and ChatGPT leads China? Set per-faction overrides:

```env
AI_PROVIDER=gemini                # default for any faction without an override
NATO_AI_PROVIDER=anthropic        # NATO uses Claude
RUSSIA_AI_PROVIDER=gemini         # Russia uses Gemini
CHINA_AI_PROVIDER=openai          # China uses ChatGPT
NARRATOR_AI_PROVIDER=anthropic    # Narrator uses Claude

# You'll need API keys for each provider you use
GEMINI_API_KEY=...
OPENAI_API_KEY=...
ANTHROPIC_API_KEY=...
```

Or pick them in the browser: **New game** has a menu per seat, which overrides these for that game.

## Advanced Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `AI_PROVIDER` | `gemini` | Global default: `gemini`, `openai`, `anthropic`, or `claude-code` |
| `NATO_AI_PROVIDER` | _(uses global)_ | Override provider for NATO faction |
| `RUSSIA_AI_PROVIDER` | _(uses global)_ | Override provider for Russia faction |
| `CHINA_AI_PROVIDER` | _(uses global)_ | Override provider for China faction |
| `NARRATOR_AI_PROVIDER` | _(uses global)_ | Override provider for the narrator |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model override |
| `OPENAI_MODEL` | `gpt-5.6-luna` | OpenAI model override |
| `OPENAI_REASONING_EFFORT` | `none` | Reasoning effort for GPT-5+ / o-series models (use `minimal` for older GPT-5 models that lack `none`) |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible endpoint (for local models, Azure, etc.) |
| `ANTHROPIC_MODEL` | `claude-sonnet-5` | Anthropic model override |
| `CLAUDE_CODE_MODEL` | `sonnet` | Model for the `claude-code` provider |
| `CLAUDE_CODE_BIN` | `claude` | Path to the Claude Code CLI |
| `SKIP_MODEL_CHECK` | _(unset)_ | Set to `1` to skip the startup model check |
| `SCENARIO` | `default` | Starting position. `default` is the lopsided real-world map; `mirror` gives all three factions identical land (plains, same yields), forces, stock, tech and warheads, with no continent bonuses, so identical play ends in a draw. `cold-war` is 1962 with Kennedy, Khrushchev and Mao; `pacific` puts NATO next door to China and leaves Europe empty. Also pickable under **New game**. Files live in `game/scenarios/` |
| `WILDCARDS` | _(scenario's own)_ | World events and secret objectives: `1` on, `0` off. Unset, they are on everywhere except `mirror`. See [the rules](../game/rules.md#world-events-and-secret-objectives) |
| `STRUCTURED_OUTPUT` | _(off)_ | `1` uses each vendor's native structured output for faction orders: OpenAI JSON mode, Gemini `application/json`, and for Anthropic a forced `submit_orders` tool call. It changes what the models are doing, so it's recorded in the game and the summary. A server that rejects it (an OpenAI-compatible one without JSON mode) forfeits turns rather than silently falling back |
| `SEED` | _(random per game)_ | Seed for every die roll (a number, or any text). The same seed replays the same dice, so the same orders give the same battles. The seed of each game is shown in the opening message and the end-of-game summary |
| `<PROVIDER>_PRICE_INPUT_PER_M` / `_OUTPUT_PER_M` | _(built-in table)_ | Override the USD-per-million-token price used for the cost estimate, e.g. `OPENAI_PRICE_INPUT_PER_M=0.2` and `OPENAI_PRICE_OUTPUT_PER_M=1.2`. Set both. A model with no price shows tokens but no cost |

The `OPENAI_BASE_URL` option means you can use any OpenAI-compatible API, including local models via Ollama, LM Studio, or vLLM.

**Startup model check.** When the server boots it asks each configured provider whether its model id exists, using the provider's model-metadata endpoint (no tokens are spent). If a model id is unknown or an API key is rejected, the server refuses to start and names the env var to fix. If the provider can't be reached (offline, timeout, rate limit, server error) it logs a warning and starts anyway. With a custom `OPENAI_BASE_URL`, a missing model is only a warning, because not every OpenAI-compatible server implements the models endpoint. Set `SKIP_MODEL_CHECK=1` to skip the check.

## Cost Controls

- Default to cheap, fast models (Gemini 3.5 Flash-Lite, GPT-5.6 Luna, Claude Sonnet 5)
- Compact JSON format for all orders (no prose in game data)
- 15-second timeouts prevent runaway calls
- A rate limit (429), provider error (5xx) or dropped connection is retried up to twice with exponential backoff (1s, 2s, honouring `Retry-After`, capped at 8s) instead of forfeiting the turn; timeouts and other 4xx errors are not retried (`server/retry.ts`)
- **New game** shows the number of calls and a rough cost before anything is spent (`GET /api/estimate`)
- Games end after `maxTurns` turns (20, set in `game/initial-world.json`; 5 to 40 under **New game**) and the turn loop stops itself, so a 20-turn game is at most 80 provider calls (three factions + the narrator per turn)
- Every call's tokens, latency and estimated cost are tallied per faction and shown live in the UI (`GET /api/state` carries the same numbers as `usage`). Prices are a small table in `server/pricing.ts` taken from third-party trackers, so check them before quoting a figure, and override them in `.env` if they are stale

**Rough cost of a full 20-turn game.** A faction prompt is about 10-13k characters on turn 1 (measured), roughly 3k tokens, and grows as the game does; the figures below assume about 4k input and 150 output tokens per faction call and a small narrator call, with unmeasured output lengths. That is about 250k input and 11k output tokens per game: roughly **$0.10** on Gemini 3.5 Flash-Lite, **$0.06** on GPT-5.6 Luna and **$0.60** on Claude Sonnet 5 at the listed prices. Treat these as order-of-magnitude; the in-game Cost readout is the real number.
