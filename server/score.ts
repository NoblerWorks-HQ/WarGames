/** How a faction is scored when nobody has won outright by the last turn. */

import type { Faction } from './types.js'

export const POINTS_PER_TERRITORY = 10
export const POINTS_PER_TECH_LEVEL = 2
/** Resources that buy one point, and the most points a stockpile can ever be worth: two territories. */
export const STOCK_PER_POINT = 20
export const MAX_STOCK_POINTS = 20

/** Told to every faction in its briefing, so the leaders play for what actually decides the game. */
export const SCORING_RULE =
  `If nobody wins outright, the highest score after the last turn wins: ${POINTS_PER_TERRITORY} per territory + ${POINTS_PER_TECH_LEVEL} per tech level ` +
  `+ 1 per ${STOCK_PER_POINT} stockpiled resources (at most ${MAX_STOCK_POINTS}). Land wins; hoarding does not, so spend. ` +
  'A completed secret objective, if you were given one, adds 20. ' +
  'A faction with no territory and no units at the end of a turn is eliminated.'

export function scoreFaction(f: Pick<Faction, 'resources' | 'tech' | 'eliminated'>, territories: number): number {
  if (f.eliminated) return 0
  const stock = Object.values(f.resources).reduce((a, b) => a + (b || 0), 0)
  const tech = Object.values(f.tech).reduce((a, b) => a + (b || 0), 0)
  return territories * POINTS_PER_TERRITORY + tech * POINTS_PER_TECH_LEVEL + Math.min(MAX_STOCK_POINTS, Math.floor(stock / STOCK_PER_POINT))
}
