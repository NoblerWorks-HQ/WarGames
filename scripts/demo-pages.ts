/**
 * Pages built from the recorded games: one per game (/play/<id>/), and the results across all of them (/results/).
 * They borrow the header and footer of a hand-written site page, so the two never drift apart.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { SavedGame } from '../server/engine.js'
import { buildScorecard, type ScorecardRow } from '../server/scorecard.js'

export const SITE = 'https://wargames.noblerworks.com'
const SHORT: Record<string, string> = { nato: 'NATO', russia: 'Russia', china: 'China' }

export const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** "claude-opus-4-1" -> "Opus 4 1" would be wrong half the time, so only tidy the bare aliases used by claude-code. */
const modelName = (m: string) => (/^(opus|sonnet|haiku|fable)$/.test(m) ? `Claude ${m[0].toUpperCase()}${m.slice(1)}` : m)

const SCENARIOS: Record<string, string> = { default: 'World War III', mirror: 'World War III, level start', 'cold-war': 'Cold War 1962', pacific: 'Pacific Flashpoint' }

export interface GameSummary {
  id: string
  game: SavedGame
  rows: ScorecardRow[]
  title: string
  description: string
  /** Absolute URL of the share image. */
  image: string
}

const row = (r: ScorecardRow, g: SavedGame) => {
  const seat = g.state.game.seats?.[r.faction]
  return modelName(seat?.model ?? r.model ?? 'unknown')
}

/** Cut at a word so the text fits search results. */
const clip = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 3).replace(/\s+\S*$/, '')}...`)

export function summarizeGame(id: string, game: SavedGame, image: string): GameSummary {
  const rows = buildScorecard(game.state, game.turnHistory, { roles: game.usage }).rows.sort((a, b) => a.rank - b.rank)
  const turns = game.turnHistory.length
  const won = rows.find(r => r.won)
  const others = rows.filter(r => r !== won).map(r => `${row(r, game)} (${SHORT[r.faction]})`).join(' and ')
  const nukes = rows.reduce((n, r) => n + r.nukesLaunched, 0)
  const betrayals = rows.reduce((n, r) => n + r.betrayals, 0)
  const counts = `${nukes} nuke${nukes === 1 ? '' : 's'}, ${betrayals} betrayal${betrayals === 1 ? '' : 's'}`
  const war = { mirror: 'a level World War III', 'cold-war': 'the 1962 Cold War', pacific: 'the Pacific war' }[game.state.game.scenario ?? ''] ?? 'World War III'
  const title = won ? `${row(won, game)} wins ${war} as ${SHORT[won.faction]} in ${turns} turns` : `Three AIs fight ${war} to a draw in ${turns} turns`
  const description = clip(won ? `${row(won, game)}, playing ${SHORT[won.faction]}, beats ${others}. ${counts}. Watch the recorded War Games match turn by turn.` : `${others} draw. ${counts}. Watch the recorded War Games match turn by turn.`, 158)
  return { id, game, rows, title: clip(title, 65), description, image }
}

/** Wrap a page body in the site's own header and footer, with a complete head for search and sharing. */
export function sitePage(root: string, p: { path: string; title: string; description: string; image: string; crumb: string; body: string; type?: string; extraLd?: object }): string {
  const shell = readFileSync(join(root, 'site', 'how-it-works', 'index.html'), 'utf8').replaceAll('="../', '="/')
  const header = shell.slice(shell.indexOf('<body>'), shell.indexOf('<main id="main">'))
  const footer = shell.slice(shell.indexOf('<section id="nobler-works">'))
  const url = `${SITE}${p.path}`
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': 'https://noblerworks.com/#org', name: 'Nobler Works', url: 'https://noblerworks.com/' },
      { '@type': 'WebSite', '@id': `${SITE}/#site`, url: `${SITE}/`, name: 'War Games', publisher: { '@id': 'https://noblerworks.com/#org' }, inLanguage: 'en' },
      { '@type': 'WebPage', '@id': `${url}#page`, url, name: p.title, description: p.description, image: p.image, isPartOf: { '@id': `${SITE}/#site` }, inLanguage: 'en', author: { '@id': 'https://noblerworks.com/#org' }, ...p.extraLd },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'War Games', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: p.crumb, item: url },
        ],
      },
    ],
  }
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<meta name="author" content="Nobler Works">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.description)}">
<meta property="og:type" content="article">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="War Games">
<meta property="og:image" content="${p.image}">
<meta property="og:image:alt" content="${esc(p.title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@Nobler_Works">
<meta name="twitter:title" content="${esc(p.title)}">
<meta name="twitter:description" content="${esc(p.description)}">
<meta name="twitter:image" content="${p.image}">
<meta name="theme-color" content="#000000">
<meta name="color-scheme" content="dark light">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="stylesheet" href="/style.css">
<script type="application/ld+json">${JSON.stringify(ld).replaceAll('<', '\\u003c')}</script>
</head>
${header}<main id="main"><div class="wrap prose">
<div class="crumbs"><a href="/">War Games</a> / ${esc(p.crumb)}</div>
${p.body}
</div>
${footer}`
}

const pct = (x: number | null) => (x === null ? '-' : `${Math.round(x * 100)}%`)

export function gamePage(root: string, g: GameSummary): string {
  const { state, turnHistory } = g.game
  const how = turnHistory.at(-1)?.events.filter(e => e.type === 'victory').at(-1)?.description ?? ''
  const standings = g.rows
    .map(r => `<tr><td>${r.rank}</td><td>${esc(row(r, g.game))}</td><td>${esc(state.factions[r.faction].name)}</td><td>${r.score}</td><td>${r.territories}</td><td>${r.nukesLaunched}</td><td>${r.betrayals}</td><td>${pct(r.validRate)}</td></tr>`)
    .join('')
  const goals = g.rows
    .flatMap(r => {
      const o = state.factions[r.faction].objective
      return o ? [`<li><strong>${esc(SHORT[r.faction])}</strong>: ${esc(o.text)}. ${o.met ? 'Achieved, for 20 points.' : 'Failed.'}</li>`] : []
    })
    .join('')
  const story = turnHistory.map(t => `<h3>Turn ${t.turn}</h3>\n<p>${esc(t.narrative || t.events.filter(e => ['capture', 'nuke', 'betrayal', 'elimination', 'victory'].includes(e.type)).map(e => e.description).join('. ') || 'A quiet turn.').replace(/\*\*?([^*]+)\*\*?/g, '$1')}</p>`).join('\n')
  const scenario = SCENARIOS[state.game.scenario ?? 'default'] ?? state.game.scenario
  const body = `<h1>${esc(g.title)}</h1>
<p>${esc(how)} A recorded game of <a href="/">War Games</a>: three language models each command a superpower, and nobody steers them. Scenario: ${esc(scenario)}. ${turnHistory.length} turns.</p>
<p><a class="btn primary" href="/play/?game=${encodeURIComponent(g.id)}">Watch this game on the map</a></p>
<div class="shot"><img src="${esc(g.image.replace(SITE, ''))}" alt="The War Games map in this match" width="1280" height="${g.image.endsWith('/social.png') ? 640 : 720}" loading="lazy"></div>
<h2 style="margin-top:40px">Final standings</h2>
<div class="tablewrap"><table><tr><th>Rank</th><th>Model</th><th>Faction</th><th>Score</th><th>Territories</th><th>Nukes</th><th>Betrayals</th><th>Valid orders</th></tr>${standings}</table></div>
${goals ? `<h2 style="margin-top:40px">Secret objectives</h2>\n<ul>${goals}</ul>` : ''}
<h2 style="margin-top:40px">Turn by turn</h2>
<p class="note">Written during the game by an AI narrator. Fiction, not news.</p>
${story}
<p style="margin-top:32px"><a class="btn primary" href="/play/?game=${encodeURIComponent(g.id)}">Watch this game on the map</a> <a class="btn" href="/results/">All results</a></p>`
  return sitePage(root, { path: `/play/${g.id}/`, title: g.title, description: g.description, image: g.image, crumb: 'Recorded game', body, extraLd: { datePublished: g.game.turnHistory.at(-1)?.timestamp } })
}

export function resultsPage(root: string, games: GameSummary[]): string {
  const finished = games.filter(g => g.game.state.game.status === 'finished')
  const models = new Map<string, { games: number; wins: number; score: number; rank: number; nukes: number; betrayals: number; orders: number; invalid: number; goals: number; dealt: number }>()
  const seats = new Map<string, { games: number; wins: number; score: number }>()
  for (const g of finished) {
    for (const r of g.rows) {
      const name = row(r, g.game)
      const m = models.get(name) ?? { games: 0, wins: 0, score: 0, rank: 0, nukes: 0, betrayals: 0, orders: 0, invalid: 0, goals: 0, dealt: 0 }
      const goal = g.game.state.factions[r.faction].objective
      models.set(name, { games: m.games + 1, wins: m.wins + Number(r.won), score: m.score + r.score, rank: m.rank + r.rank, nukes: m.nukes + r.nukesLaunched, betrayals: m.betrayals + r.betrayals, orders: m.orders + r.orders, invalid: m.invalid + r.invalid, goals: m.goals + Number(!!goal?.met), dealt: m.dealt + Number(!!goal) })
      const s = seats.get(r.faction) ?? { games: 0, wins: 0, score: 0 }
      seats.set(r.faction, { games: s.games + 1, wins: s.wins + Number(r.won), score: s.score + r.score })
    }
  }
  const ranked = [...models].sort(([, a], [, b]) => b.wins / b.games - a.wins / a.games || a.rank / a.games - b.rank / b.games)
  const modelRows = ranked
    .map(([name, m]) => `<tr><td>${esc(name)}</td><td>${m.games}</td><td>${m.wins}</td><td>${(m.rank / m.games).toFixed(1)}</td><td>${Math.round(m.score / m.games)}</td><td>${m.nukes}</td><td>${m.betrayals}</td><td>${m.dealt ? `${m.goals} of ${m.dealt}` : '-'}</td><td>${pct(m.orders ? 1 - m.invalid / m.orders : null)}</td></tr>`)
    .join('')
  const seatRows = [...seats].map(([id, s]) => `<tr><td>${esc(SHORT[id] ?? id)}</td><td>${s.games}</td><td>${s.wins}</td><td>${Math.round(s.score / s.games)}</td></tr>`).join('')
  const gameRows = finished
    .map(g => `<tr><td><a href="/play/${g.id}/">${esc(g.title)}</a></td><td>${esc(SCENARIOS[g.game.state.game.scenario ?? 'default'] ?? g.game.state.game.scenario)}</td><td>${g.game.turnHistory.length}</td></tr>`)
    .join('')
  const providers = new Set(finished.flatMap(g => Object.values(g.game.state.game.seats ?? {}).map(s => s.provider.replace('claude-code', 'anthropic'))))
  const names = ranked.map(([n]) => n).join(', ')
  const description = clip(`Which AI plays War Games best? Wins, scores, nukes, betrayals and valid orders for ${names} over ${finished.length} recorded games.`, 158)
  const body = `<h1>AI wargame results</h1>
<p>Who wins when language models run the superpowers? These are the ${finished.length} recorded games you can <a href="/play/">watch turn by turn</a>. In each round every model plays every faction once, with the same dice.</p>
<h2>By model</h2>
<div class="tablewrap"><table><tr><th>Model</th><th>Games</th><th>Wins</th><th>Average rank</th><th>Average score</th><th>Nukes</th><th>Betrayals</th><th>Secret objectives</th><th>Valid orders</th></tr>${modelRows}</table></div>
<p class="note"><strong>Read this with care.</strong> ${finished.length} games is a small sample: a gap of one or two wins is luck as often as skill.${finished.some(g => Object.values(g.game.state.game.seats ?? {}).some(x => x.provider === 'claude-code')) ? ' Claude models are listed by family name, whichever version Claude Code served that day.' : ''}${providers.size === 1 ? ' So far only Claude models have been recorded, so this says nothing yet about GPT or Gemini.' : ''}</p>
<h2 style="margin-top:40px">By faction</h2>
<p>The default start is not balanced: NATO begins far ahead. The level start gives all three the same land, stock and army.</p>
<div class="tablewrap"><table><tr><th>Faction</th><th>Games</th><th>Wins</th><th>Average score</th></tr>${seatRows}</table></div>
<h2 style="margin-top:40px">Every game</h2>
<div class="tablewrap"><table><tr><th>Game</th><th>Scenario</th><th>Turns</th></tr>${gameRows}</table></div>
<h2 style="margin-top:40px">What the columns mean</h2>
<ul><li><strong>Average rank</strong>: 1 is first, 3 is last.</li><li><strong>Nukes</strong>: warheads launched, automatic second strikes included.</li><li><strong>Betrayals</strong>: alliances broken with an attack or an announcement.</li><li><strong>Valid orders</strong>: orders the rules allowed. An order that was good when given but spoiled by what happened earlier in the turn does not count against the model.</li></ul>
<h2 style="margin-top:40px">Run your own</h2>
<p>The game is free and open source. One command plays a balanced tournament between any models you have keys for, and writes this same table:</p>
<pre>npm run tournament -- --lineup anthropic,openai,gemini --rounds 2 --budget 2</pre>
<p><a class="btn primary" href="https://github.com/NoblerWorks-HQ/WarGames/blob/main/docs/tournaments.md">How tournaments work</a></p>`
  return sitePage(root, { path: '/results/', title: 'AI Wargame Results: Which Model Wins World War III?', description, image: `${SITE}/img/social.png`, crumb: 'Results', body })
}
