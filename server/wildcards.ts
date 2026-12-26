/**
 * World events and secret objectives ("wildcards"): what keeps two games on the same map from
 * playing out alike. Both are drawn from the game's seed, apart from the battle dice, so a
 * tournament round deals every model the same events and the same objective in the same seat.
 */

import { mulberry32 } from './rng.js'
import type { GameEvent, GameState, Objective } from './types.js'

/** A world event strikes on every 4th turn. */
export const WORLD_EVENT_EVERY = 4
/** What a completed secret objective is worth at the end of the game: two territories. */
export const OBJECTIVE_POINTS = 20
/** Producers paid extra gold during an oil shock. */
export const OIL_TERRITORIES = ['middle_east', 'iran', 'colombia_venezuela']
export const OIL_GOLD = 4
const OIL_TURNS = 3

const pick = <T>(xs: T[], rng: () => number): T => xs[Math.floor(rng() * xs.length)]
const alive = (s: GameState) => Object.entries(s.factions).filter(([, f]) => !f.eliminated)

type EventMaker = (s: GameState, rng: () => number) => { description: string; to?: string } | null

/** Each applies itself to the state and says what happened, or returns null when it has nothing to act on. */
const EVENTS: Record<string, EventMaker> = {
  oil_shock(s) {
    s.game.oilShockUntil = s.game.turn + OIL_TURNS
    const names = OIL_TERRITORIES.map(t => s.map.territories[t]?.name).filter(Boolean)
    return { description: `OIL SHOCK: ${names.join(', ')} pay +${OIL_GOLD} gold a turn to whoever holds them, for ${OIL_TURNS} turns`, to: OIL_TERRITORIES[0] }
  },
  coup(s, rng) {
    const garrisoned = new Set(Object.values(s.factions).flatMap(f => f.units.map(u => u.territory)))
    // Never a faction's last land: a coup unsettles an empire, it does not end one
    const open = Object.entries(s.map.territories).filter(([id, t]) => t.owner && !garrisoned.has(id) && Object.values(s.map.territories).filter(o => o.owner === t.owner).length > 1)
    if (!open.length) return null
    const [id, t] = pick(open, rng)
    const loser = s.factions[t.owner!].name
    t.owner = null
    t.fortified = false
    t.mercenaries = 2
    return { description: `COUP in ${t.name}: with no troops there, ${loser} loses control and 2 mercenary bands take over`, to: id }
  },
  harvest_failure(s) {
    for (const [, f] of alive(s)) f.resources.food -= Math.floor(f.resources.food / 4)
    return { description: 'HARVEST FAILURE: every faction loses a quarter of its food' }
  },
  tech_leak(s) {
    const total = (f: GameState['factions'][string]) => Object.values(f.tech).reduce((a, b) => a + b, 0)
    const top = Math.max(...alive(s).map(([, f]) => total(f)))
    const behind = alive(s).filter(([, f]) => total(f) < top)
    if (!behind.length) return null
    for (const [, f] of behind) f.resources.knowledge += 4
    return { description: `TECH LEAK: stolen blueprints give ${behind.map(([, f]) => f.name).join(' and ')} 4 knowledge` }
  },
  cyberattack(s) {
    const ranked = alive(s).sort((a, b) => b[1].resources.gold - a[1].resources.gold)
    const [, rich] = ranked[0]
    const loss = Math.floor(rich.resources.gold / 5)
    if (loss < 1 || rich.resources.gold === ranked[1]?.[1].resources.gold) return null
    rich.resources.gold -= loss
    return { description: `CYBERATTACK on the world's richest treasury: ${rich.name} loses ${loss} gold` }
  },
  peace_summit(s) {
    const loyal = alive(s).filter(([, f]) => !f.oathbreaker)
    if (!loyal.length) return null
    for (const [, f] of loyal) f.resources.influence += 4
    return { description: `PEACE SUMMIT: ${loyal.map(([, f]) => f.name).join(', ')} gain 4 influence. Oathbreakers are not invited` }
  },
}

/** This turn's world event, already applied to the state; null on the turns between. */
export function worldEvent(s: GameState): GameEvent | null {
  if (!s.game.wildcards || s.game.turn % WORLD_EVENT_EVERY !== 0 || s.game.turn >= s.game.maxTurns) return null
  // One stream per turn, so a reloaded game meets the same events without saving any extra state
  const rng = mulberry32(((s.game.seed ?? 0) + Math.imul(s.game.turn, 7919)) >>> 0)
  const names = Object.keys(EVENTS)
  const first = Math.floor(rng() * names.length)
  for (let i = 0; i < names.length; i++) {
    const name = names[(first + i) % names.length]
    const hit = EVENTS[name](s, rng)
    if (hit) return { type: 'world_event', faction: 'world', description: hit.description, ...(hit.to ? { to: hit.to } : {}), details: { event: name } }
  }
  return null
}

/** Deal each faction one secret objective. */
export function dealObjectives(s: GameState): void {
  const rng = mulberry32(((s.game.seed ?? 0) ^ 0x5ec4e7) >>> 0)
  const ids = Object.keys(s.factions)
  for (const id of ids) {
    const away = Object.keys(s.map.territories).filter(t => s.map.territories[t].owner !== id)
    const a = pick(away, rng)
    const b = pick(away.filter(t => t !== a), rng)
    const rival = pick(ids.filter(o => o !== id), rng)
    const coast = Math.max(5, Object.values(s.map.territories).filter(t => t.owner === id && t.terrain === 'coast').length + 2)
    const name = (t: string) => s.map.territories[t].name
    const options: Objective[] = [
      { kind: 'hold', territories: [a, b], text: `Hold both ${name(a)} and ${name(b)} when the game ends` },
      { kind: 'coast', count: coast, text: `Hold ${coast} or more coast territories when the game ends` },
      { kind: 'cripple', faction: rival, count: 3, text: `See ${s.factions[rival].name} end the game with 3 territories or fewer` },
      { kind: 'loyal', text: 'End the game in an alliance, never having broken one' },
      { kind: 'arsenal', count: 4, text: 'End the game with 4 or more nuclear warheads' },
    ]
    s.factions[id].objective = pick(options, rng)
  }
}

export function objectiveMet(s: GameState, factionId: string): boolean {
  const f = s.factions[factionId]
  const o = f.objective
  if (!o || f.eliminated) return false
  const held = (id: string) => Object.values(s.map.territories).filter(t => t.owner === id)
  switch (o.kind) {
    case 'hold': return (o.territories ?? []).every(t => s.map.territories[t]?.owner === factionId)
    case 'coast': return held(factionId).filter(t => t.terrain === 'coast').length >= (o.count ?? 0)
    case 'cripple': return held(o.faction ?? '').length <= (o.count ?? 0)
    case 'loyal': return f.alliances.length > 0 && !f.oathbreaker
    case 'arsenal': return f.nukes >= (o.count ?? 0)
  }
}
