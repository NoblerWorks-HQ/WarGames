# War Games

**Three AI models, one world map, nuclear weapons.** NATO, Russia and China are each commanded by a large language model that plans, negotiates, betrays and attacks, turn after turn. Pick Claude, Gemini, GPT, a local model, or Claude Code on your own subscription, and mix them per faction.

An open-source project by **[Nobler Works](https://noblerworks.com/)**.

<div align="center">

[![Watch a replay](https://img.shields.io/badge/%E2%96%B6_Watch_a_replay-in_your_browser-c0392b?style=for-the-badge)](https://wargames.noblerworks.com/play/)
[![Visit the website](https://img.shields.io/badge/Website-wargames.noblerworks.com-000000?style=for-the-badge&logo=googlechrome&logoColor=white)](https://wargames.noblerworks.com/)

[![Two turns of a recorded game: armies move, then NATO launches a nuclear strike on western Russia](screenshots/replay.gif)](https://wargames.noblerworks.com/play/)

**[▶ Watch three Claude models fight it out](https://wargames.noblerworks.com/play/)**: a full recorded game, nothing to install.

</div>

- **See what they say and what they think.** The War Room shows each leader's public statements beside its private reasoning and its actual orders.
- **Take a seat yourself.** Play NATO, Russia or China against two models, with their plans hidden from you until the end.
- **No two games alike.** Four scenarios, secret objectives, and world events from coups to oil shocks.
- **Compare models fairly.** Tournaments rotate every model through every seat with shared dice, then rank them by Elo. [See the results so far](https://wargames.noblerworks.com/results/).
- **Real rules, strictly enforced.** Fog of war, alliances and oathbreaking, sabotage, sanctions, fallout and automatic second strikes. Illegal orders are rejected, never corrected.
- **Share the good bits.** Turn any turn of a replay into a short video or a still, in your browser.
- **Know what it costs.** You see an estimate before you start and the spend live. A standard 20-turn game is at most 80 AI calls.

## Quick Start

```bash
git clone https://github.com/NoblerWorks-HQ/WarGames.git
cd WarGames
npm install

# Configure your AI provider
cp .env.example .env
# Edit .env with your API key

# Run (starts both server + client)
npm run dev
```

Open http://localhost:3000 and click **New game**. The API server listens on 127.0.0.1:3001 only (set `HOST=0.0.0.0` to expose it on your network - every game spends your provider key).

No API key? If you have [Claude Code](https://claude.com/claude-code) installed and signed in, set `AI_PROVIDER=claude-code` in `.env`. All providers, local models and per-faction setup: [Configuration](docs/configuration.md).

## How It Works

Each turn (every 10-15 seconds):

1. The game engine builds a briefing for each faction with visible territories, resources, units, and valid actions
2. All three AI factions receive their briefing and respond with up to 3 orders (move, attack, fortify, recruit, trade, spy, research, diplomacy, message, sabotage, sanction, nuke, ...). The briefing includes the messages, trades and alliance proposals other factions sent them, and the private `notes` memo they wrote themselves last turn (replaced whenever they send new notes)
3. Orders are resolved strictly: an unknown unit id or an out-of-range move is rejected, not corrected. The faction that resolves first rotates each turn, so no seat (or provider) always gets the first move
4. A narrator AI writes a dramatic CNN-style news recap. It is told the turn's public events, public statements, betrayals, standings and the previous bulletin, never private reasoning or notes
5. The map updates in real-time

### Factions

| Faction | Leader | Strategy |
|---------|--------|----------|
| **NATO** | President Trump | Tech advantage, coalition warfare, aggressive dealmaking |
| **Russia** | President Putin | Defensive depth, nuclear deterrence, cold calculation |
| **China** | President Xi Jinping | Economic leverage, patience, long-term strategy |

The full rules are in [game/rules.md](game/rules.md), and [how nukes resolve](docs/architecture.md#nuclear-exchange) has its own section.

## Modding the game

The game content lives in `game/` and is the place to start if you want to change how War Games plays:

- [`game/rules.md`](game/rules.md) - the full rules as the engine enforces them: map, resources, units, orders, combat, diplomacy, tech and victory conditions.
- [`game/tech-tree.json`](game/tech-tree.json) - the four research tracks (military, economic, intelligence, nuclear).
- [`game/initial-world.json`](game/initial-world.json) - starting territories, adjacency, resources and units.
- [`game/scenarios/`](game/scenarios/) - other starts (level, Cold War 1962, Pacific), each a short file of what differs. Drop in your own and it shows up under New game.
- [`game/factions/`](game/factions/) - the persona prompt each faction's AI plays.

`rules.md` and `tech-tree.json` are documentation: the code doesn't read them and the AIs never see them. The numbers that are actually enforced (costs, ranges, combat) are in `server/engine.ts`, so update `rules.md` whenever you rebalance.

## Development

```bash
npm run dev      # Client + server (hot reload)
npm run server   # Server only
npm run client   # Vite dev server only
npm run build    # Production build
npm run typecheck # Type-check client + server (tsc --noEmit)
npm test         # Turn-resolver tests (vitest, AI mocked - no API key needed)
npm start        # Production server: API + built client (run `npm run build` first) on http://localhost:3001
```

## Docs

- [Configuration](docs/configuration.md) - AI providers, every env variable, costs
- [Controls and saved games](docs/playing.md) - every button, replays, recaps, the HTTP endpoints
- [Tournaments and leaderboard](docs/tournaments.md) - compare models head to head
- [Hosting a read-only demo](docs/demo-hosting.md) - share your own games, with Docker or as static files
- [Architecture](docs/architecture.md) - project structure, the turn loop, nuclear exchange
- [Features](docs/FEATURES.md) - every user-visible feature, verified against the code
- [Game rules](game/rules.md) - the rules as the engine enforces them
- [Contributing](CONTRIBUTING.md) and [open work](TODO.md)

## Built by Nobler Works

War Games is one of the open-source demos from [Nobler Works](https://noblerworks.com/), a small studio that builds AI agents, simulations and real-time dashboards. The same parts power client work: several models coordinating under rules they cannot break, every decision logged and scored, cost capped per run, and a replay anyone can audit. If you want agents like these working in your own domain, [talk to us](https://noblerworks.com/).

## License

MIT

<!-- nobler-footer:start - shared block, kept in sync across Nobler Works public repos -->

---

<div align="center" markdown="1">

## More from Nobler Works

### Our products

<a href="https://gitgood.dev/?utm_source=github&utm_medium=readme&utm_campaign=nobler-footer&utm_content=WarGames"><img src="https://gitgood.dev/og-image.png" alt="gitGood.dev - train for the tech role, not just the interview" width="260"></a>
<a href="https://semantix.chat/?utm_source=github&utm_medium=readme&utm_campaign=nobler-footer&utm_content=WarGames"><img src="https://semantix.chat/og/home.png" alt="Semantix.chat - talk your way to fluency with an AI language tutor" width="260"></a>
<a href="https://achilles.fit/?utm_source=github&utm_medium=readme&utm_campaign=nobler-footer&utm_content=WarGames"><img src="https://achilles.fit/og/home.png" alt="Achilles.fit - adaptive training plans with an AI coach" width="260"></a>

**[gitGood.dev](https://gitgood.dev/?utm_source=github&utm_medium=readme&utm_campaign=nobler-footer&utm_content=WarGames)** - train for the tech role, not just the interview · **[Semantix.chat](https://semantix.chat/?utm_source=github&utm_medium=readme&utm_campaign=nobler-footer&utm_content=WarGames)** - talk your way to fluency with an AI language tutor · **[Achilles.fit](https://achilles.fit/?utm_source=github&utm_medium=readme&utm_campaign=nobler-footer&utm_content=WarGames)** - adaptive training plans with an AI coach

### Free and open source

Free, open-source projects from the [Nobler Works](https://noblerworks.com/) team. If one helps you, a ⭐ helps the next person find it.

</div>

| Project | What it is | |
|---|---|---|
| 🛰️ **[IRONSIGHT](https://github.com/NoblerWorks-HQ/IRONSIGHT)** | Real-time OSINT command center - 50+ live intel feeds, no API keys | **[Website →](https://ironsight.noblerworks.com/)** |
| 🔮 **[Forbidden Knowledge](https://github.com/NoblerWorks-HQ/forbidden-knowledge)** | Lost civilizations, secret societies, banned books and Bible codes - every claim checked against the sources | **[Website →](https://forbidden.noblerworks.com/)** |
| ⛏️ **[Minecraft Agentic Builder](https://github.com/NoblerWorks-HQ/minecraft-agentic)** | A crew of AI agents builds Minecraft worlds live in your browser | [Repo →](https://github.com/NoblerWorks-HQ/minecraft-agentic) |
| 📚 **[AI Zero to Hero](https://github.com/PatrickWiloak/ai-zero-to-hero)** | Everything AI in one place: learn, use at work, build, govern, get hired - plus 156 landmark papers in plain language | **[Website →](https://ai.noblerworks.com/)** |
| ☁️ **[Cloud Zero to Hero](https://github.com/PatrickWiloak/cloud-zero-to-hero)** | AWS, Azure, GCP, Kubernetes, DevOps and FinOps: 79 cert guides, concepts and labs | **[Website →](https://cloud.noblerworks.com/)** |
| 🗄️ **[Data Zero to Hero](https://github.com/PatrickWiloak/data-zero-to-hero)** | Data engineering, databases, Snowflake, Databricks, Kafka: cert guides and paths | **[Website →](https://data.noblerworks.com/)** |
| 🔐 **[Security Zero to Hero](https://github.com/PatrickWiloak/security-zero-to-hero)** | CISSP, Security+, cloud security, compliance and zero trust | **[Website →](https://security.noblerworks.com/)** |
| 🧠 **[Bedrock RAG with S3 Vectors](https://github.com/PatrickWiloak/bedrock-rag-s3-vectors-tutorial)** | Deploy document Q&A on AWS Bedrock in under 10 minutes (CDK or Terraform) | [Repo →](https://github.com/PatrickWiloak/bedrock-rag-s3-vectors-tutorial) |
| 🏃 **[Proper Training for Distance Running](https://github.com/PatrickWiloak/proper-distance-running-training-guidance)** | Evidence-based running guide with twelve 5K-to-marathon plans | **[Read online →](https://achilles.fit/guides)** |

<div align="center" markdown="1">

**Follow Nobler Works**

[![Website](https://img.shields.io/badge/Website-000000?style=for-the-badge&logo=googlechrome&logoColor=white)](https://noblerworks.com/) [![X](https://img.shields.io/badge/X-000000?style=for-the-badge&logo=x&logoColor=white)](https://x.com/Nobler_Works) [![YouTube](https://img.shields.io/badge/YouTube-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://www.youtube.com/@NoblerWorks) [![TikTok](https://img.shields.io/badge/TikTok-000000?style=for-the-badge&logo=tiktok&logoColor=white)](https://www.tiktok.com/@noblerworks) [![Threads](https://img.shields.io/badge/Threads-000000?style=for-the-badge&logo=threads&logoColor=white)](https://www.threads.com/@noblerworks)

**Follow Patrick Wiloak**, founder

[![LinkedIn](https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/patricklukewilson) [![X](https://img.shields.io/badge/X-000000?style=for-the-badge&logo=x&logoColor=white)](https://x.com/PatrickWiloak) [![YouTube](https://img.shields.io/badge/YouTube-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://youtube.com/@patrickwiloak) [![Instagram](https://img.shields.io/badge/Instagram-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://instagram.com/patrickwiloak) [![Portfolio](https://img.shields.io/badge/Portfolio-000000?style=for-the-badge&logo=googlechrome&logoColor=white)](https://patrickwiloak.com)

**Need something like this built for your domain? [Get in touch →](https://noblerworks.com/)**

</div>

<!-- nobler-footer:end -->
