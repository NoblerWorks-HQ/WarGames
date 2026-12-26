/**
 * Build the static, serverless demo published at wargames.noblerworks.com/play/.
 *
 *   npm run build:demo            # games from demo-games/, output to site/play/
 *
 * 1. Starts the real server with READ_ONLY=1 on the saved games in demo-games/ (no AI is ever called).
 * 2. Saves each GET the UI makes as a JSON file under site/play/api/, plus each game's recap page,
 *    so the demo shows exactly what the server would send.
 * 3. Builds the UI with VITE_STATIC_DEMO=1 and base /play/: src/static-demo.ts answers /api calls
 *    from those files and refuses every write. It opens the newest finished game and replays it.
 * 4. Writes a page per game (site/play/<id>/), their sitemap, and the results page (site/results/).
 *
 * site/play/ and site/results/ are generated (gitignored); the Pages workflow runs this before checking and deploying site/.
 */
import { spawn, execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { SavedGame } from '../server/engine.js'
import { gamePage, resultsPage, SITE, summarizeGame, type GameSummary } from './demo-pages.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const gamesDir = resolve(root, process.env.DEMO_GAMES_DIR || 'demo-games')
const outDir = join(root, 'site', 'play')
const port = Number(process.env.DEMO_PORT || 3917)
const origin = `http://127.0.0.1:${port}`

const TITLE = 'War Games replay: three Claude models fight World War III'
const DESCRIPTION =
  'Watch a recorded War Games match in your browser: NATO, Russia and China each played by a different Claude model, every order and nuke on the map.'

function fail(msg: string): never {
  console.error(`build-demo: ${msg}`)
  process.exit(1)
}

async function get(path: string): Promise<string> {
  const res = await fetch(origin + path)
  if (!res.ok) fail(`GET ${path} -> HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
  return res.text()
}

async function waitForServer(): Promise<void> {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${origin}/api/config`)).ok) return
    } catch {
      // not listening yet
    }
    await new Promise(r => setTimeout(r, 200))
  }
  fail(`server did not start on port ${port}`)
}

function write(rel: string, body: string): void {
  const file = join(outDir, rel)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, body)
}

// Build the UI first: vite empties site/play/, then the captured API files go in beside it.
rmSync(outDir, { recursive: true, force: true })
execFileSync('npx', ['vite', 'build', '--base', '/play/', '--outDir', outDir, '--emptyOutDir'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, VITE_STATIC_DEMO: '1' },
})

// tsx directly (not via npx), in its own process group, so stopping it stops the server too.
const server = spawn(join(root, 'node_modules', '.bin', 'tsx'), ['server/index.ts'], {
  cwd: root,
  detached: true,
  env: { ...process.env, READ_ONLY: '1', GAMES_DIR: gamesDir, PORT: String(port), HOST: '127.0.0.1', SKIP_MODEL_CHECK: '1' },
  stdio: ['ignore', 'ignore', 'inherit'],
})
const summaries: GameSummary[] = []
try {
  await waitForServer()
  const games = JSON.parse(await get('/api/games')) as { id: string; status: string }[]
  if (!games.some(g => g.status === 'finished')) fail(`no finished game in ${gamesDir}; copy one in from games/ first`)
  // The UI opens the first finished game listed; featured.txt (one game id) puts that game first.
  const featuredFile = join(gamesDir, 'featured.txt')
  const featured = existsSync(featuredFile) ? readFileSync(featuredFile, 'utf8').trim() : ''
  if (featured) {
    const i = games.findIndex(g => g.id === featured)
    if (i < 0) fail(`featured.txt names "${featured}", which is not a game in ${gamesDir}`)
    games.unshift(...games.splice(i, 1))
  }
  write('api/games.json', JSON.stringify(games))
  for (const g of games) {
    if (!/^[A-Za-z0-9_-]+$/.test(g.id)) fail(`unexpected game id "${g.id}"`)
    const saved = await get(`/api/games/${encodeURIComponent(g.id)}`)
    write(`api/games/${g.id}.json`, saved)
    // Share image, made with the replay's CLIP > STILL IMAGE button
    const image = join(gamesDir, `${g.id}.jpg`)
    if (existsSync(image)) {
      mkdirSync(join(outDir, g.id), { recursive: true })
      copyFileSync(image, join(outDir, g.id, 'preview.jpg'))
    }
    if (g.status === 'finished') summaries.push(summarizeGame(g.id, JSON.parse(saved) as SavedGame, existsSync(image) ? `${SITE}/play/${g.id}/preview.jpg` : `${SITE}/img/social.png`))
    write(`api/recap/${g.id}.html`, await get(`/api/recap?id=${encodeURIComponent(g.id)}`))
  }
  for (const path of ['config', 'state', 'chat', 'turns', 'scorecard', 'leaderboard', 'providers', 'scenarios']) {
    write(`api/${path}.json`, await get(`/api/${path}`))
  }
  console.log(`build-demo: ${games.length} game(s) captured from ${gamesDir}`)
} finally {
  if (server.pid) process.kill(-server.pid, 'SIGTERM')
}

// The page is a public landing for search: the same head tags as the other site/ pages
// (.github/scripts/check-site.py checks them), with its own title, description and canonical address.
const url = `${SITE}/play/`
const ld = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': `${SITE}/#site`, url: `${SITE}/`, name: 'War Games', inLanguage: 'en' },
    {
      '@type': 'WebPage',
      '@id': `${url}#page`,
      url,
      name: TITLE,
      description: DESCRIPTION,
      isPartOf: { '@id': `${SITE}/#site` },
      inLanguage: 'en',
      publisher: { '@type': 'Organization', '@id': 'https://noblerworks.com/#org', name: 'Nobler Works', url: 'https://noblerworks.com/' },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'War Games', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Watch a replay', item: url },
      ],
    },
  ],
}
const head = [
  `<title>${TITLE}</title>`,
  `<meta name="description" content="${DESCRIPTION}">`,
  `<link rel="canonical" href="${url}">`,
  '<meta name="robots" content="index, follow, max-image-preview:large">',
  `<meta property="og:title" content="${TITLE}">`,
  `<meta property="og:description" content="${DESCRIPTION}">`,
  '<meta property="og:type" content="website">',
  `<meta property="og:url" content="${url}">`,
  '<meta property="og:site_name" content="War Games">',
  `<meta property="og:image" content="${SITE}/img/social.png">`,
  '<meta name="twitter:card" content="summary_large_image">',
  `<meta name="twitter:image" content="${SITE}/img/social.png">`,
  '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
  `<script type="application/ld+json">${JSON.stringify(ld)}</script>`,
  // Opt-in analytics + cookie banner (site/site-analytics.js); does nothing off wargames.noblerworks.com.
  '<script defer src="/site-analytics.js"></script>',
].join('\n  ')
const indexFile = join(outDir, 'index.html')
const before = readFileSync(indexFile, 'utf8')
const html = before.replace(/<title>[^<]*<\/title>/, head)
if (html === before) fail('could not set the page head in index.html')
writeFileSync(indexFile, html)

// Two games can end alike (same model, faction and length); search needs distinct titles
const seen = new Map<string, number>()
for (const s of summaries) {
  const n = (seen.get(s.title) ?? 0) + 1
  seen.set(s.title, n)
  if (n > 1) s.title = `${s.title.slice(0, 60)} (${n})`
}
for (const s of summaries) write(`${s.id}/index.html`, gamePage(root, s))
write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${summaries.map(s => `  <url><loc>${SITE}/play/${s.id}/</loc><priority>0.6</priority></url>`).join('\n')}\n</urlset>\n`
)
const resultsDir = join(root, 'site', 'results')
mkdirSync(resultsDir, { recursive: true })
writeFileSync(join(resultsDir, 'index.html'), resultsPage(root, summaries))
console.log(`build-demo: wrote ${outDir} (${summaries.length} game pages) and ${resultsDir}`)
