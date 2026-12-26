# Hosting a read-only demo

[Back to the README](../README.md)

`READ_ONLY=1` turns the server into a public showcase of saved games:
- **No API keys, no spend**: providers are never contacted, and the server refuses every request except GET.
- **Viewing is private to each visitor**: the browser shows the newest finished game and can load, replay and share any other, without touching what other visitors see.
- **Hidden controls**: anything that would play or change a game is hidden.

With Docker (put the games to show in `demo-games/` first, or mount them):

```bash
docker build -t wargames-demo .
docker run -p 3001:3001 wargames-demo
# or: docker run -p 3001:3001 -v "$PWD/games:/app/demo-games:ro" wargames-demo
```

Any Node host also works: `npm ci && npm run build`, then run `READ_ONLY=1 HOST=0.0.0.0 GAMES_DIR=demo-games npx tsx server/index.ts`. Set `PORT` if the host assigns one. In read-only mode the server also accepts requests from its own origin, which a public host needs. Normal mode keeps the strict localhost-only origin check, because there a request can spend your API keys.

The shared recap pages need no server at all, so you can put them straight on GitHub Pages.

## Static replay (no server)

`npm run build:demo` builds the whole UI as static files in `site/play/`, published at <https://wargames.noblerworks.com/play/>. It starts the read-only server on `demo-games/` for a moment, saves every response the UI asks for as a JSON file, and builds the UI with `VITE_STATIC_DEMO=1`, which answers `/api` calls from those files ([src/static-demo.ts](../src/static-demo.ts)). The page opens the game in `demo-games/featured.txt` and plays its replay. The Pages workflow runs it on every deploy; `site/play/` is not committed.
