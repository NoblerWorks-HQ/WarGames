/** Covert orders, sanctions, world events, secret objectives, overtaken orders and the human seat. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FactionOrders, Order } from './types.js'

const orders: Record<string, Order[]> = {}
vi.mock('./ai.js', () => ({
  MAX_ORDERS: 3,
  getFactionOrders: vi.fn(async (id: string): Promise<FactionOrders> => ({ orders: orders[id] ?? [], reasoning: '' })),
  getNarrative: vi.fn(async () => 'narrative'),
}))
const { GameEngine, listScenarios, scenarioInfo } = await import('./engine.js')
const { dealObjectives, objectiveMet, worldEvent, WORLD_EVENT_EVERY } = await import('./wildcards.js')
const { parseHumanOrders } = await import('./human.js')
const { buildScorecard } = await import('./scorecard.js')
const { estimateGame } = await import('./pricing.js')
const ai = await import('./ai.js')

let e: InstanceType<typeof GameEngine>
const f = (id: string) => e.state.factions[id]
const land = (id: string) => e.state.map.territories[id]
const briefing = (id: string) => JSON.parse(vi.mocked(ai.getFactionOrders).mock.calls.filter(c => c[0] === id).at(-1)![2])

beforeEach(() => {
  for (const k of Object.keys(orders)) delete orders[k]
  vi.spyOn(console, 'log').mockImplementation(() => {})
  e = new GameEngine({ seed: 7, wildcards: false })
  e.reset()
})

describe('late tech', () => {
  it('sabotage needs intelligence 2, wrecks a fort first, then steals gold, and stays anonymous', async () => {
    orders.russia = [{ action: 'sabotage', target: 'east_asia' }]
    f('russia').tech.intelligence = 1
    expect((await e.executeTurn()).events.find(x => x.faction === 'russia')).toMatchObject({ type: 'invalid' })

    f('russia').tech.intelligence = 2
    f('russia').resources.influence = 6
    land('east_asia').fortified = true
    orders.russia = [{ action: 'sabotage', target: 'east_asia' }, { action: 'sabotage', target: 'east_asia' }]
    const r = await e.executeTurn()
    expect(land('east_asia').fortified).toBe(false)
    expect(r.events.filter(x => x.type === 'sabotage').map(x => x.description)).toEqual([expect.stringMatching(/wrecked/), expect.stringMatching(/3 gold is stolen/)])
    orders.russia = []
    await e.executeTurn()
    const seen = JSON.stringify([briefing('china').inbox, briefing('china').recentEvents])
    expect(seen).toContain('unknown origin')
    expect(seen).not.toMatch(/Russian Federation sabotages/)
  })

  it('a false flag hurts one unit and everyone else is told a third faction did it', async () => {
    Object.assign(f('china').tech, { intelligence: 3 })
    f('china').resources.influence = 10
    const before = f('russia').units.filter(u => u.territory === 'western_russia').reduce((n, u) => n + u.hp, 0)
    orders.china = [{ action: 'false_flag', target: 'western_russia', to: 'nato' }]
    const r = await e.executeTurn()
    expect(f('russia').units.filter(u => u.territory === 'western_russia').reduce((n, u) => n + u.hp, 0)).toBe(before - 1)
    expect(r.events.find(x => x.type === 'false_flag')?.description).toMatch(/People's Republic of China.*frames NATO/)
    orders.china = []
    await e.executeTurn()
    const russia = JSON.stringify(briefing('russia'))
    expect(russia).toMatch(/NATO \/ United States strikes Russian Federation/)
    expect(russia).not.toContain('FALSE FLAG')
    expect(JSON.stringify(briefing('china').recentEvents)).toContain('FALSE FLAG')
    // the news bulletin is fooled too
    expect(vi.mocked(ai.getNarrative).mock.calls.map(c => c[0]).join()).not.toContain('FALSE FLAG')
  })

  it('sanctions need economic 3, cost the target gold for 3 turns and block its trade', async () => {
    f('nato').tech.economic = 3
    orders.nato = [{ action: 'sanction', to: 'china' }, { action: 'sanction', to: 'china' }]
    orders.china = [{ action: 'trade', to: 'russia', offer: { gold: 1 } }]
    const r = await e.executeTurn()
    expect(r.events.filter(x => x.type === 'sanction')).toHaveLength(1)
    expect(r.events.find(x => x.faction === 'china')).toMatchObject({ type: 'invalid', description: expect.stringMatching(/sanctions/) })
    const twin = new GameEngine({ seed: 7, wildcards: false })
    twin.restore(e.snapshot())
    delete twin.state.factions.china.sanctions
    orders.nato = orders.china = []
    await e.executeTurn()
    await twin.executeTurn()
    // 3 gold, and the 10% interest on it
    expect(twin.state.factions.china.resources.gold - f('china').resources.gold).toBeGreaterThanOrEqual(3)
    for (let i = 0; i < 3; i++) await e.executeTurn()
    expect(f('china').sanctions).toBeUndefined()
  })

  it('from intelligence 1, spying on a territory also gives away its owner\'s last orders', async () => {
    orders.china = [{ action: 'fortify', territory: 'east_asia' }]
    orders.nato = [{ action: 'spy', target: 'east_asia' }]
    await e.executeTurn()
    await e.executeTurn()
    expect(briefing('nato').interceptedOrders).toEqual({ china: [{ action: 'fortify', territory: 'east_asia' }] })
    expect(briefing('russia').interceptedOrders).toBeUndefined()
  })

  it('Central Banking takes 1 gold off a recruit', async () => {
    const costOf = async (economic: number) => {
      const run = async (list: Order[]) => {
        const g = new GameEngine({ seed: 7, wildcards: false })
        g.reset()
        g.state.factions.china.tech.economic = economic
        orders.china = list
        await g.executeTurn()
        return g.state.factions.china.resources.gold
      }
      return (await run([])) - (await run([{ action: 'recruit', type: 'infantry', territory: 'east_asia' }]))
    }
    expect([await costOf(1), await costOf(2)]).toEqual([2, 1])
  })
})

describe('overtaken orders', () => {
  it('an order good at briefing time but beaten by a rival is not counted against the model', async () => {
    // Russia moves first on turn 2 and nukes the unit China ordered to move
    await e.executeTurn()
    const u = f('china').units[0]
    land(u.territory).owner = 'china'
    f('russia').tech.nuclear = 2
    f('russia').nukes = 1
    orders.russia = [{ action: 'nuke', target: u.territory }]
    orders.china = [{ action: 'recruit', type: 'infantry', territory: u.territory }, { action: 'recruit', type: 'infantry', territory: 'nowhere' }]
    const r = await e.executeTurn()
    expect(r.events.filter(x => x.type === 'invalid').map(x => !!x.details?.overtaken)).toEqual([true, false])
    const row = buildScorecard(e.state, e.turnHistory, { roles: {} }).rows.find(x => x.faction === 'china')!
    expect(row).toMatchObject({ orders: 2, invalid: 1, overtaken: 1, validRate: 0.5 })
  })

  it('ordering the same unit twice, or overspending, is still the model\'s mistake', async () => {
    const u = f('china').units[0].id
    f('china').resources.gold = 0
    orders.china = [{ action: 'move', unit: u, to: 'southeast_asia' }, { action: 'move', unit: u, to: 'east_asia' }, { action: 'recruit', type: 'artillery', territory: 'east_asia' }]
    const r = await e.executeTurn()
    const bad = r.events.filter(x => x.type === 'invalid')
    expect(bad).toHaveLength(2)
    expect(bad.some(x => x.details?.overtaken)).toBe(false)
  })
})

describe('wildcards', () => {
  it('are on by default, off in the mirror scenario, and can be forced either way', () => {
    const on = (o: object) => { const g = new GameEngine({ seed: 1, ...o }); g.reset(); return [g.state.game.wildcards, !!g.state.factions.nato.objective] }
    expect(on({})).toEqual([true, true])
    expect(on({ scenario: 'mirror' })).toEqual([false, false])
    expect(on({ wildcards: false })).toEqual([false, false])
    expect(on({ scenario: 'mirror', wildcards: true })).toEqual([true, true])
  })

  it('strike every 4th turn, the same way for the same seed, and are told to everyone that turn', async () => {
    const play = async (seed: number) => {
      const g = new GameEngine({ seed })
      g.reset()
      const seen: string[] = []
      for (let i = 0; i < 12; i++) seen.push(...(await g.executeTurn()).events.filter(x => x.type === 'world_event').map(x => `${g.state.game.turn} ${x.description}`))
      return seen
    }
    const a = await play(5)
    expect(a.map(x => Number(x.split(' ')[0]) % WORLD_EVENT_EVERY)).toEqual(a.map(() => 0))
    expect(a.length).toBeGreaterThan(1)
    expect(await play(5)).toEqual(a)
    const g = new GameEngine({ seed: 5 })
    g.reset()
    for (let i = 0; i < 4; i++) await g.executeTurn()
    for (const id of ['nato', 'russia', 'china']) expect(briefing(id).breakingNews).toHaveLength(1)
  })

  it('every event leaves a legal board, over many seeds', () => {
    const kinds = new Set<string>()
    for (let seed = 0; seed < 60; seed++) {
      const g = new GameEngine({ seed })
      g.reset()
      g.state.game.turn = 4
      const ev = worldEvent(g.state)!
      kinds.add(String(ev.details!.event))
      for (const x of Object.values(g.state.factions)) for (const n of Object.values(x.resources)) expect(Number.isInteger(n) && n >= 0).toBe(true)
      for (const id of Object.keys(g.state.factions)) expect(Object.values(g.state.map.territories).some(t => t.owner === id)).toBe(true)
    }
    expect([...kinds].sort()).toEqual(['coup', 'cyberattack', 'harvest_failure', 'oil_shock', 'peace_summit', 'tech_leak'])
  })

  it('a secret objective is told only to its owner and pays 20 points at the end', async () => {
    const g = new GameEngine({ seed: 3 })
    g.reset()
    g.state.game.maxTurns = 1
    g.state.factions.nato.objective = { kind: 'hold', territories: ['alaska'], text: 'Hold Alaska' }
    g.state.factions.russia.objective = { kind: 'arsenal', count: 99, text: 'Impossible' }
    const plain = new GameEngine({ seed: 3, wildcards: false })
    plain.reset()
    plain.state.game.maxTurns = 1
    await g.executeTurn()
    expect(briefing('nato').secretObjective).toContain('Hold Alaska')
    expect(JSON.stringify(briefing('china'))).not.toContain('Hold Alaska')
    await plain.executeTurn()
    expect(g.state.factions.nato.score - plain.state.factions.nato.score).toBe(20)
    expect(g.state.factions.nato.objective!.met).toBe(true)
    expect(g.state.factions.russia.score).toBe(plain.state.factions.russia.score)
  })

  it('objectives are never already met at the start, in any scenario', () => {
    for (const scenario of listScenarios()) {
      let met = 0
      for (let seed = 0; seed < 40; seed++) {
        const g = new GameEngine({ seed, scenario, wildcards: true })
        g.reset()
        dealObjectives(g.state)
        for (const id of Object.keys(g.state.factions)) if (objectiveMet(g.state, id) && g.state.factions[id].objective!.kind !== 'cripple') met++
      }
      expect(met, scenario).toBe(0)
    }
  })
})

describe('scenarios', () => {
  it('each has a title and a description for the setup screen', () => {
    for (const s of listScenarios().map(scenarioInfo)) {
      expect(s.title).toBeTruthy()
      expect(s.description.length).toBeGreaterThan(20)
    }
  })
  it('Cold War tells the narrator who leads', async () => {
    const g = new GameEngine({ seed: 1, scenario: 'cold-war' })
    g.reset()
    vi.mocked(ai.getNarrative).mockClear()
    await g.executeTurn()
    expect(vi.mocked(ai.getNarrative).mock.calls[0][0]).toContain('Khrushchev')
  })
})

describe('a person in a seat', () => {
  const human = () => {
    const g = new GameEngine({ seed: 7, wildcards: true })
    g.human = 'china'
    g.reset()
    return g
  }

  it('the turn waits for their orders; no model is called for the seat', async () => {
    const g = human()
    vi.mocked(ai.getFactionOrders).mockClear()
    const turn = g.executeTurn()
    await new Promise(r => setTimeout(r, 5))
    expect(g.control().awaiting).toEqual({ seat: 'china', turn: 1 })
    expect(JSON.parse(g.humanBriefing()!.briefing).you).toBe('china')
    expect(g.submitOrders(2, { orders: [] })).toBe(false)
    expect(g.submitOrders(1, { orders: [{ action: 'fortify', territory: 'east_asia' }] })).toBe(true)
    expect(g.submitOrders(1, { orders: [] })).toBe(false)
    const r = await turn
    expect(r.events.some(x => x.type === 'fortify' && x.faction === 'china')).toBe(true)
    expect(vi.mocked(ai.getFactionOrders).mock.calls.map(c => c[0]).sort()).toEqual(['nato', 'russia'])
  })

  it('stopping drops the waiting turn instead of leaving it hanging or saving a forfeit', async () => {
    const g = human()
    const turn = g.executeTurn()
    await new Promise(r => setTimeout(r, 5))
    g.stop()
    await expect(turn).rejects.toThrow(/discarded/)
    expect(g.humanBriefing()).toBeNull()
    expect(g.turnHistory).toHaveLength(0)
  })

  it('sees only its own side until the game ends', async () => {
    const g = human()
    orders.nato = [{ action: 'research', tech: 'military' }, { action: 'message', to: 'russia', message: 'psst' }]
    const turn = g.executeTurn()
    await new Promise(r => setTimeout(r, 5))
    g.submitOrders(1, { orders: [] })
    const r = await turn
    expect(g.viewer()).toBe('china')
    const view = g.viewFor('china')
    expect(view.factions.nato).toMatchObject({ hidden: true, nukes: 0, score: 0 })
    expect(view.factions.nato.objective).toBeUndefined()
    expect(view.factions.nato.units.some(u => u.territory === 'eastern_na')).toBe(false)
    expect(view.factions.china.objective).toBeDefined()
    expect(g.eventsFor('china', r.events).some(x => x.type === 'research')).toBe(false)
    const readable = g.chatLog.filter(m => !m.audience || m.audience.includes('china')).map(m => m.message).join()
    expect(readable).not.toMatch(/psst|researches/)
    g.state.game.status = 'finished'
    expect(g.viewer()).toBeNull()
  })

  it('a saved game keeps the seat', () => {
    const g = human()
    const b = new GameEngine({ seed: 1 })
    b.restore(g.snapshot())
    expect(b.human).toBe('china')
  })
})

describe('parseHumanOrders', () => {
  it('accepts good orders and strips unknown fields', () => {
    expect(parseHumanOrders([{ action: 'move', unit: 'china-inf-1', to: 'india', evil: 1 }])).toMatchObject({ orders: [{ action: 'move', unit: 'china-inf-1', to: 'india' }] })
    expect(parseHumanOrders([])).toMatchObject({ orders: [] })
  })
  it('refuses junk', () => {
    for (const bad of [null, 'x', [{}], [{ action: 'win' }], [{ action: 'move', to: '../x' }], [{ action: 'trade', to: 'constructor', offer: { gold: 1 } }], [{ action: 'trade', to: 'nato', offer: { gold: -5 } }], Array(4).fill({ action: 'message', message: 'a' })]) {
      expect(typeof parseHumanOrders(bad), JSON.stringify(bad)).toBe('string')
    }
  })
})

describe('estimateGame', () => {
  it('adds up priced seats, and names the ones it cannot price', () => {
    const est = estimateGame({ nato: { provider: 'human', model: 'you' }, russia: { provider: 'openai', model: 'gpt-5.6-luna' }, china: { provider: 'claude-code', model: 'opus' }, narrator: { provider: 'gemini', model: 'mystery' } }, 20, {})
    expect(est).toMatchObject({ calls: 60, unpriced: ['narrator'], subscription: ['china'] })
    expect(est.usd).toBeCloseTo(20 * (6500 * 0.2 + 1000 * 1.2) / 1e6)
  })
})
