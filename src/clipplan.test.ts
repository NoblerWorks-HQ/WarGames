import { describe, expect, it } from 'vitest'
import { clipAt, clipEvents, clipLength, EVENT_MS, highlights, INTRO_MS, NUKE_MS, OUTRO_MS, stillAt } from './clipplan.js'
import type { GameEvent, TurnFrame, TurnResult } from './types.js'

const ev = (type: string, description = type): GameEvent => ({ type, faction: 'nato', description }) as GameEvent
const turn = (n: number, ...types: string[]): TurnResult => ({ turn: n, timestamp: '', orders: {}, events: types.map(t => ev(t)), frame: {} as TurnFrame })

describe('highlights', () => {
  it('puts the nuke first, skips quiet turns and turns with no frame', () => {
    const noFrame = { ...turn(4, 'nuke'), frame: undefined }
    expect(highlights([turn(1, 'move', 'recruit'), turn(2, 'betrayal'), turn(3, 'nuke', 'combat'), noFrame, turn(5, 'capture')]).map(h => h.turn)).toEqual([3, 2])
  })
})

describe('clip timeline', () => {
  it('keeps the five biggest events in the order they happened', () => {
    const t = turn(1, 'capture', 'nuke', 'combat', 'capture', 'invalid', 'betrayal', 'combat')
    expect(clipEvents(t).map(e => e.type)).toEqual(['capture', 'nuke', 'combat', 'capture', 'betrayal'])
    expect(clipEvents({ ...t, events: [ev('diplomacy', 'NATO proposes alliance with China')] })).toEqual([])
  })
  it('takes the still while the biggest event is playing', () => {
    const events = [ev('combat'), ev('nuke'), ev('capture')]
    expect(clipAt(events, stillAt(events)).playing).toBe(events[1])
    expect(stillAt([])).toBe(INTRO_MS)
  })
  it('walks through intro, each event, then the outro', () => {
    const events = [ev('combat'), ev('nuke')]
    expect(clipLength(events)).toBe(INTRO_MS + EVENT_MS + NUKE_MS + OUTRO_MS)
    expect(clipAt(events, 0)).toEqual({ done: 0, playing: null, t: 0 })
    expect(clipAt(events, INTRO_MS)).toMatchObject({ done: 0, playing: events[0], t: 0 })
    expect(clipAt(events, INTRO_MS + EVENT_MS + NUKE_MS / 2)).toMatchObject({ done: 1, playing: events[1], t: 0.5 })
    expect(clipAt(events, clipLength(events))).toMatchObject({ done: 2, playing: null })
  })
})
