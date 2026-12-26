export interface Territory {
  name: string
  terrain: 'plains' | 'mountains' | 'coast'
  continent: string
  lat: number
  lng: number
  owner: string | null
  fortified: boolean
  resources: Record<string, number>
  mercenaries: number
  /** Set by a nuclear strike: the yield is wiped until this turn, then restored. */
  fallout?: { until: number; resources: Record<string, number> }
}

export interface Unit {
  id: string
  type: 'infantry' | 'armor' | 'artillery'
  territory: string
  hp: number
  xp: number
}

export interface Faction {
  name: string
  agent: string
  resources: { gold: number; food: number; iron: number; influence: number; knowledge: number; uranium: number }
  units: Unit[]
  tech: { military: number; economic: number; intelligence: number; nuclear: number }
  nukes: number
  oathbreaker: boolean
  alliances: string[]
  pacts: string[]
  territoryCount: number
  score: number
  /** The turn this faction was knocked out (no territory, no units). It takes no further part. */
  eliminated?: number
  /** Turns in a row it has met the economic victory condition. */
  economicTurns?: number
  /** Dealt at the start when wildcards are on; worth OBJECTIVE_POINTS at the end. Secret from the other factions. */
  objective?: Objective
  /** Sanctioned by a rival: loses gold and cannot trade through this turn. */
  sanctions?: { by: string; until: number }
  /** Set in what a human player is shown of a rival: its stock, tech and arsenal are withheld. */
  hidden?: boolean
}

export interface Objective {
  kind: 'hold' | 'coast' | 'cripple' | 'loyal' | 'arsenal'
  text: string
  territories?: string[]
  faction?: string
  count?: number
  /** Settled when the game ends. */
  met?: boolean
}

export interface ContinentBonus {
  name: string
  bonus: Record<string, number>
  territories: string[]
}

export interface GameState {
  game: {
    name: string
    turn: number
    maxTurns: number
    status: 'active' | 'finished'
    startedAt: string | null
    victor: string | null
    /** Seed of the dice for this game; the same seed replays the same rolls. */
    seed?: number
    /** Starting position this game was set up from. */
    scenario?: string
    /** True when faction replies used native structured output (STRUCTURED_OUTPUT=1). */
    structuredOutput?: boolean
    /** Seat -> provider/model that played it, when known. */
    seats?: Record<string, SeatModel>
    /** One line about this starting position, for the setup screen. */
    description?: string
    /** World events and secret objectives are in play. */
    wildcards?: boolean
    /** Oil producers pay extra gold through this turn. */
    oilShockUntil?: number
    /** The seat a person plays, if any. */
    human?: string
    /** Who leads each faction in this scenario, for the narrator. */
    cast?: string
  }
  map: {
    territories: Record<string, Territory>
    adjacency: Record<string, string[]>
    continents: Record<string, ContinentBonus>
  }
  factions: Record<string, Faction>
  victoryConditions: {
    domination: { territoriesRequired: number }
    economic: { goldRequired: number; coastTerritoriesRequired: number; /** Turns in a row it must hold; 1 in saves from before this existed. */ turnsRequired?: number }
    diplomatic: { alliancesRequired: number; turnsRequired: number }
  }
}

export interface Order {
  action: string
  unit?: string
  to?: string
  target?: string
  territory?: string
  type?: string
  cost?: Record<string, number>
  offer?: Record<string, number>
  request?: Record<string, number>
  tech?: string
  proposal?: string
  duration?: number
  message?: string
}

export interface FactionOrders {
  orders: Order[]
  reasoning?: string
  /** Private memo the faction wants back in its next briefing (replaces its previous notes). */
  notes?: string
}

export interface TurnResult {
  turn: number
  timestamp: string
  orders: Record<string, FactionOrders>
  events: GameEvent[]
  narrative?: string
  /** Board after the turn, for replays. Absent in saves from before replays existed. */
  frame?: TurnFrame
}

export interface GameEvent {
  type: 'move' | 'attack' | 'fortify' | 'recruit' | 'trade' | 'spy' | 'research' | 'diplomacy' | 'combat' | 'capture' | 'victory' | 'forfeit' | 'invalid' | 'nuke' | 'build_nuke' | 'betrayal' | 'message' | 'hire_mercenary' | 'attrition' | 'elimination' | 'economic_lead' | 'world_event' | 'sabotage' | 'false_flag' | 'sanction'
  faction: string
  description: string
  from?: string
  to?: string
  details?: Record<string, unknown>
}

export interface ChatMessage {
  turn: number
  timestamp: string
  agent: string
  agentName: string
  channel: 'command' | 'nato' | 'russia' | 'china' | 'diplomacy' | 'observer'
  message: string
  /** Factions allowed to read this while a person is playing; absent = everyone, [] = spectators only. */
  audience?: string[]
}

/** The board after a turn: just what changes, laid over the game's map to replay it. */
export interface TurnFrame {
  territories: Record<string, { owner: string | null; fortified: boolean; mercenaries: number; fallout?: boolean }>
  factions: Record<string, Pick<Faction, 'units' | 'score' | 'territoryCount' | 'resources' | 'tech' | 'nukes' | 'alliances' | 'oathbreaker' | 'eliminated' | 'economicTurns'>>
}

/** Which provider and model played a seat. */
export interface SeatModel {
  provider: string
  model: string
}
