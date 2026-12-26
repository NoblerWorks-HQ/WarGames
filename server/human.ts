/** Orders typed by a person: checked and trimmed here, then judged by the engine exactly like a model's. */

import { ACTION_NAMES } from './actions.js'
import { MAX_ORDERS } from './ai.js'
import type { FactionOrders, Order } from './types.js'

const TEXT_FIELDS = ['unit', 'to', 'target', 'territory', 'type', 'tech', 'proposal'] as const
const ID = /^[A-Za-z0-9_-]{1,60}$/

/** The cleaned orders, or a message saying what is wrong with them. */
export function parseHumanOrders(raw: unknown): FactionOrders | string {
  if (!Array.isArray(raw)) return 'orders must be a list'
  if (raw.length > MAX_ORDERS) return `at most ${MAX_ORDERS} orders a turn`
  const orders: Order[] = []
  for (const o of raw as Record<string, unknown>[]) {
    if (typeof o !== 'object' || o === null || typeof o.action !== 'string' || !ACTION_NAMES.includes(o.action)) return 'unknown action'
    const order: Order = { action: o.action }
    for (const k of TEXT_FIELDS) {
      const v = o[k]
      if (v === undefined || v === '') continue
      // Ids are looked up as object keys, so names every object already has must not get through
      if (typeof v !== 'string' || !ID.test(v) || v in Object.prototype) return `${o.action}: bad ${k}`
      order[k] = v
    }
    if (typeof o.message === 'string') order.message = o.message.slice(0, 280)
    if (o.offer !== undefined) {
      if (typeof o.offer !== 'object' || o.offer === null) return 'trade: bad offer'
      const offer = Object.entries(o.offer as Record<string, unknown>)
      if (!offer.length || offer.some(([k, n]) => !ID.test(k) || !Number.isInteger(n) || (n as number) < 1)) return 'trade: offer whole amounts of 1 or more'
      order.offer = Object.fromEntries(offer) as Record<string, number>
    }
    orders.push(order)
  }
  return { orders, reasoning: orders.length ? '(played by a person)' : 'passes the turn' }
}
