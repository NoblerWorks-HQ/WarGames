/** What goes into a clip: which turns are worth sharing, and the order things happen in. No DOM here, so it can be tested. */

import type { GameEvent, TurnResult } from './types.js'

/** How much a viewer cares, per event type. Anything missing is left out of clips. */
const WEIGHT: Record<string, number> = { nuke: 10, elimination: 9, victory: 8, betrayal: 7, false_flag: 6, sanction: 4, sabotage: 4, world_event: 3, combat: 2, capture: 2, diplomacy: 1 }

const weightOf = (e: GameEvent) => (e.type === 'diplomacy' && !/form an alliance/.test(e.description) ? 0 : (WEIGHT[e.type] ?? 0))

export interface Highlight {
  turn: number
  label: string
}

/** The turns most worth sharing, best first. */
export function highlights(turns: TurnResult[], max = 6): Highlight[] {
  return turns
    .filter(t => t.frame)
    .map(t => {
      const best = [...t.events].sort((a, b) => weightOf(b) - weightOf(a))[0]
      return { turn: t.turn, label: best?.description ?? '', score: best ? weightOf(best) * 10 + t.events.reduce((n, e) => n + weightOf(e), 0) : 0, top: best ? weightOf(best) : 0 }
    })
    .filter(h => h.top >= 3)
    .sort((a, b) => b.score - a.score || a.turn - b.turn)
    .slice(0, max)
    .map(({ turn, label }) => ({ turn, label }))
}

/** The up-to-five events a clip of this turn shows, in the order they happened. */
export function clipEvents(turn: TurnResult): GameEvent[] {
  return turn.events
    .map((e, i) => ({ e, i, w: weightOf(e) }))
    .filter(x => x.w > 0)
    .sort((a, b) => b.w - a.w || a.i - b.i)
    .slice(0, 5)
    .sort((a, b) => a.i - b.i)
    .map(x => x.e)
}

export const INTRO_MS = 1000
export const EVENT_MS = 1500
export const NUKE_MS = 2600
export const OUTRO_MS = 1800

const lengthOf = (e: GameEvent) => (e.type === 'nuke' ? NUKE_MS : EVENT_MS)

/** The moment that makes the best still picture: the biggest event, just after it lands. */
export function stillAt(events: GameEvent[]): number {
  let at = INTRO_MS
  let best = { w: 0, ms: INTRO_MS }
  for (const e of events) {
    if (weightOf(e) > best.w) best = { w: weightOf(e), ms: at + lengthOf(e) * (e.type === 'nuke' ? 0.76 : 0.65) }
    at += lengthOf(e)
  }
  return best.ms
}

export const clipLength = (events: GameEvent[]): number => INTRO_MS + events.reduce((n, e) => n + lengthOf(e), 0) + OUTRO_MS

/** At `ms` into the clip: the event playing and how far through it is (0-1), and how many are finished. */
export function clipAt(events: GameEvent[], ms: number): { done: number; playing: GameEvent | null; t: number } {
  let left = ms - INTRO_MS
  if (left < 0) return { done: 0, playing: null, t: 0 }
  for (let i = 0; i < events.length; i++) {
    const len = lengthOf(events[i])
    if (left < len) return { done: i, playing: events[i], t: left / len }
    left -= len
  }
  return { done: events.length, playing: null, t: 0 }
}
