/** Every order a faction can give: the reply schema, the prompt and the human order form all read this list. */

import type { Faction } from './types.js'

export interface ActionInfo {
  action: string
  /** One line: cost and effect. */
  rule: string
  /** Order fields it reads. */
  fields: string[]
  /** Tech needed before the engine accepts it. */
  needs?: Partial<Faction['tech']>
}

export const ACTIONS: ActionInfo[] = [
  { action: 'move', fields: ['unit', 'to'], rule: 'Move a unit to a territory in range. Empty enemy or neutral land becomes yours.' },
  { action: 'attack', fields: ['unit', 'target'], rule: 'Attack an adjacent territory held by enemy units or mercenaries.' },
  { action: 'recruit', fields: ['type', 'territory'], rule: 'Raise a unit on land you own. Infantry 2 gold + 1 iron, armor 4 + 2, artillery 5 + 3; 1 gold less from economic 2. It acts next turn.' },
  { action: 'fortify', fields: ['territory'], rule: '2 iron: +2 defense on land you own, until it is captured.' },
  { action: 'hire_mercenary', fields: ['territory'], rule: '5 gold: take one mercenary band next to your land as infantry. Neutral land there becomes yours.' },
  { action: 'research', fields: ['tech'], rule: 'Raise one track a level: 3, 5 then 8 knowledge (nuclear 5, 8, 10 plus 3, 5, 8 uranium).' },
  { action: 'spy', fields: ['target'], rule: '2 influence (1 from intelligence 1): see that territory next turn. From intelligence 1 you also read the orders its owner gave.' },
  { action: 'diplomacy', fields: ['to', 'proposal'], rule: 'Propose an alliance. It forms when both sides propose within 2 turns.' },
  { action: 'break_alliance', fields: ['to'], rule: 'End an alliance: +3 attack this turn, and nobody will ever ally with you again.' },
  { action: 'message', fields: ['message', 'to'], rule: 'Say something in public, or in private to one faction.' },
  { action: 'trade', fields: ['to', 'offer'], rule: 'Give resources to another faction.' },
  { action: 'build_nuke', fields: [], needs: { nuclear: 1 }, rule: '10 gold + 5 uranium (8 + 3 from nuclear 2): one warhead.' },
  { action: 'nuke', fields: ['target'], needs: { nuclear: 1 }, rule: 'Spend a warhead: destroys every unit there, and the land pays nothing for 5 turns. Neighbours only, until nuclear 2.' },
  { action: 'sabotage', fields: ['target'], needs: { intelligence: 2 }, rule: '3 influence, anonymous: wreck the fortification on enemy land, or steal 3 gold from its owner if there is none.' },
  { action: 'false_flag', fields: ['target', 'to'], needs: { intelligence: 3 }, rule: '5 influence: strike enemy land (one unit there loses 1 hp) and everyone is told that the faction in "to" did it.' },
  { action: 'sanction', fields: ['to'], needs: { economic: 3 }, rule: '3 influence: for 3 turns that faction loses 3 gold a turn and nobody can trade with it.' },
]

export const ACTION_NAMES = ACTIONS.map(a => a.action)

export function unlocked(a: ActionInfo, tech: Faction['tech']): boolean {
  return Object.entries(a.needs ?? {}).every(([track, level]) => tech[track as keyof Faction['tech']] >= level)
}

/** The late-tech actions a faction has unlocked: worth prompt space only once they can be used. */
export function specialActions(tech: Faction['tech']): Record<string, string> {
  return Object.fromEntries(ACTIONS.filter(a => ['sabotage', 'false_flag', 'sanction'].includes(a.action) && unlocked(a, tech)).map(a => [a.action, `fields ${a.fields.join(' + ')}. ${a.rule}`]))
}
