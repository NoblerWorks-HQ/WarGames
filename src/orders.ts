import { el } from './dom.js'
import type { GameState } from './types.js'

type Order = { action: string; [k: string]: unknown }

interface ActionInfo { action: string; rule: string; fields: string[]; needs?: Record<string, number> }

interface Briefing {
  you: string
  resources: Record<string, number>
  tech: Record<string, number>
  nukes: number
  alliances: { with: string }[]
  secretObjective?: string
  breakingNews?: string[]
  incomingAllianceProposals: { from: string }[]
  inbox: { turn: number; from: string; text: string }[]
  unitActions: Record<string, { type: string; location: string; canMoveTo: string[]; canAttack: string[] }>
  visibleMap: Record<string, { name: string; owner: string | null; mercenaries: number; adjacent: string[] }>
  otherFactions: Record<string, { eliminated?: boolean }>
}

const LABELS: Record<string, string> = {
  move: 'Move a unit', attack: 'Attack', recruit: 'Recruit', fortify: 'Fortify', hire_mercenary: 'Hire mercenaries', research: 'Research', spy: 'Spy', diplomacy: 'Propose an alliance',
  break_alliance: 'Break an alliance', message: 'Send a message', trade: 'Send resources', build_nuke: 'Build a warhead', nuke: 'Launch a nuke', sabotage: 'Sabotage', false_flag: 'False flag attack', sanction: 'Impose sanctions',
}
const MAX_ORDERS = 3

/** Your move: build up to three orders from what your briefing allows, then end the turn. */
export class OrderPanel {
  /** The turn on screen, so polling never wipes half-made orders. */
  private shown = -1
  private orders: { order: Order; text: string }[] = []

  constructor(private host: HTMLElement, private names: Record<string, string>) {}

  hide() {
    this.shown = -1
    this.host.classList.add('hidden')
    document.body.classList.remove('my-move')
  }

  /** Follow the game: open when a turn waits for you, close when it doesn't. */
  async sync(awaiting: { seat: string; turn: number } | null | undefined, state: GameState) {
    if (!awaiting) return this.hide()
    if (awaiting.turn === this.shown) return
    this.shown = awaiting.turn
    const res = await fetch('/api/briefing').then(r => r.json()).catch(() => null)
    if (!res?.waiting || res.turn !== this.shown) {
      this.shown = -1
      return
    }
    this.orders = []
    this.render(res.briefing, res.actions, state)
    this.host.classList.remove('hidden')
    document.body.classList.add('my-move')
  }

  private render(b: Briefing, actions: ActionInfo[], state: GameState) {
    const map = state.map.territories
    const place = (id: string) => map[id]?.name ?? id
    const faction = (id: string) => this.names[id] ?? id
    const byName = (ids: string[]) => ids.map(id => [id, place(id)] as [string, string]).sort((x, y) => x[1].localeCompare(y[1]))
    const allies = b.alliances.map(a => a.with)
    const rivals = Object.entries(b.otherFactions).filter(([, f]) => !f.eliminated).map(([id]) => id)
    const mine = Object.keys(b.visibleMap).filter(t => b.visibleMap[t].owner === b.you)
    // Ownership is public knowledge on the map, so targets come from the whole board
    const enemy = Object.keys(map).filter(t => map[t].owner && map[t].owner !== b.you && !allies.includes(map[t].owner!))
    const units = (can: 'canMoveTo' | 'canAttack') => Object.entries(b.unitActions).filter(([, u]) => u[can].length).map(([id, u]) => [id, `${u.type} in ${place(u.location)} (${id})`] as [string, string])
    const near = new Set(mine.flatMap(t => b.visibleMap[t].adjacent))

    /** What each field can be, given the action (and, for a destination, the unit already picked). */
    const options = (action: string, fieldName: string, unit: string): [string, string][] => {
      switch (fieldName) {
        case 'unit': return units(action === 'attack' ? 'canAttack' : 'canMoveTo')
        case 'type': return [['infantry', 'Infantry'], ...(b.tech.military >= 1 ? [['armor', 'Armor']] : []), ...(b.tech.military >= 2 ? [['artillery', 'Artillery']] : [])] as [string, string][]
        case 'tech': return Object.entries(b.tech).filter(([, l]) => l < 3).map(([t, l]) => [t, `${t} (now ${l})`])
        case 'territory':
          if (action === 'hire_mercenary') return byName(Object.keys(b.visibleMap).filter(t => b.visibleMap[t].mercenaries > 0 && near.has(t)))
          return byName(mine)
        case 'target':
          if (action === 'attack') return byName(b.unitActions[unit]?.canAttack ?? [])
          if (action === 'spy') return byName(Object.keys(map).filter(t => map[t].owner !== b.you))
          if (action === 'nuke') return byName(Object.keys(map).filter(t => map[t].owner !== b.you && !allies.includes(map[t].owner ?? '') && (b.tech.nuclear >= 2 || near.has(t))))
          return byName(enemy)
        case 'to':
          if (action === 'move') return byName(b.unitActions[unit]?.canMoveTo ?? [])
          if (action === 'break_alliance') return allies.map(a => [a, faction(a)])
          if (action === 'message') return [['', 'Everyone'], ...rivals.map(r => [r, `Only ${faction(r)}`] as [string, string])]
          if (action === 'diplomacy') return rivals.filter(r => !allies.includes(r)).map(r => [r, faction(r)])
          return rivals.filter(r => action === 'trade' || action === 'false_flag' || !allies.includes(r)).map(r => [r, faction(r)])
        default: return []
      }
    }

    const usable = actions.filter(a => {
      if (Object.entries(a.needs ?? {}).some(([track, level]) => (b.tech[track] ?? 0) < level)) return false
      if (a.action === 'nuke' && b.nukes < 1) return false
      return a.fields.filter(x => !['proposal', 'message', 'offer', 'target', 'to'].includes(x) || (x === 'to' && a.action !== 'move' && a.action !== 'message') || (x === 'target' && a.action !== 'attack')).every(x => options(a.action, x, '').length > 0)
    })

    const actionSelect = el('select', { className: 'load-select' }, ...usable.map(a => new Option(LABELS[a.action] ?? a.action, a.action)))
    actionSelect.setAttribute('aria-label', 'Order')
    const fields = el('div', { className: 'op-fields' })
    const rule = el('p', { className: 'op-rule' })
    const list = el('ol', { className: 'op-list' })
    const error = el('div', { className: 'setup-error' })
    error.setAttribute('role', 'alert')
    const add = el('button', { className: 'btn', type: 'button' }, 'ADD ORDER')
    const end = el('button', { className: 'btn btn-start', type: 'button' }, 'END TURN')

    const drawFields = () => {
      const a = usable.find(x => x.action === actionSelect.value)!
      rule.textContent = a.rule
      fields.replaceChildren()
      for (const name of a.fields) {
        if (name === 'proposal') continue
        if (name === 'message') {
          const input = el('input', { maxLength: 280, placeholder: 'What do you say?' })
          input.dataset.field = 'message'
          input.setAttribute('aria-label', 'Message')
          fields.append(input)
        } else if (name === 'offer') {
          const amount = el('input', { type: 'number', min: '1', value: '1' })
          amount.dataset.field = 'amount'
          amount.setAttribute('aria-label', 'Amount')
          const what = el('select', { className: 'load-select' }, ...Object.entries(b.resources).filter(([, n]) => n > 0).map(([r, n]) => new Option(`${r} (you have ${n})`, r)))
          what.dataset.field = 'resource'
          what.setAttribute('aria-label', 'Resource')
          fields.append(amount, what)
        } else {
          const unit = fields.querySelector<HTMLSelectElement>('[data-field=unit]')?.value ?? ''
          const select = el('select', { className: 'load-select' }, ...options(a.action, name, unit).map(([v, t]) => new Option(t, v)))
          select.dataset.field = name
          select.setAttribute('aria-label', { unit: 'Unit', to: 'To', target: 'Target', territory: 'Where', type: 'Unit type', tech: 'Technology' }[name] ?? name)
          fields.append(select)
          if (name === 'unit') {
            select.addEventListener('change', () => {
              const dest = fields.querySelector<HTMLSelectElement>('[data-field=to], [data-field=target]')
              dest?.replaceChildren(...options(a.action, a.action === 'attack' ? 'target' : 'to', select.value).map(([v, t]) => new Option(t, v)))
            })
          }
        }
      }
      if (a.action === 'false_flag') {
        // Blame someone other than the victim
        const target = fields.querySelector<HTMLSelectElement>('[data-field=target]')!
        const blame = fields.querySelector<HTMLSelectElement>('[data-field=to]')!
        const sync = () => blame.replaceChildren(...rivals.filter(r => r !== map[target.value]?.owner).map(r => new Option(`Blame ${faction(r)}`, r)))
        target.addEventListener('change', sync)
        sync()
      }
    }

    const drawList = () => {
      list.replaceChildren(...this.orders.map((o, i) => {
        const drop = el('button', { className: 'op-drop', type: 'button', title: 'Remove' }, '\u00d7')
        drop.setAttribute('aria-label', `Remove: ${o.text}`)
        drop.addEventListener('click', () => {
          this.orders.splice(i, 1)
          drawList()
        })
        return el('li', {}, o.text, drop)
      }))
      add.disabled = this.orders.length >= MAX_ORDERS
      end.textContent = this.orders.length ? `END TURN (${this.orders.length} of ${MAX_ORDERS})` : 'PASS THIS TURN'
    }

    add.addEventListener('click', () => {
      const action = actionSelect.value
      const order: Order = { action }
      const words = [LABELS[action] ?? action]
      const get = (f: string) => fields.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-field=${f}]`)
      if (action === 'message' && !get('message')!.value.trim()) {
        error.textContent = 'Write a message first.'
        return
      }
      for (const input of fields.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-field]')) {
        const f = input.dataset.field!
        if (f === 'amount' || f === 'resource' || !input.value) continue
        order[f] = f === 'message' ? input.value.trim() : input.value
        words.push(input instanceof HTMLSelectElement ? input.selectedOptions[0].text : `"${input.value.trim()}"`)
      }
      if (action === 'trade') {
        const n = Number(get('amount')!.value)
        const what = get('resource')!.value
        if (!Number.isInteger(n) || n < 1 || n > (b.resources[what] ?? 0)) {
          error.textContent = `Send between 1 and ${b.resources[what] ?? 0} ${what}.`
          return
        }
        order.offer = { [what]: n }
        words.push(`${n} ${what}`)
      }
      if (action === 'diplomacy') order.proposal = 'alliance'
      error.textContent = ''
      this.orders.push({ order, text: words.join(' \u00b7 ') })
      drawList()
    })

    end.addEventListener('click', async () => {
      end.disabled = true
      const res = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ turn: this.shown, orders: this.orders.map(o => o.order) }) }).catch(() => null)
      if (res?.ok) {
        this.host.replaceChildren(el('div', { className: 'op-wait' }, 'Orders sent. The other leaders are deciding...'))
        return
      }
      end.disabled = false
      error.textContent = (await res?.json().catch(() => null))?.error ?? 'The server did not answer. Try again.'
    })

    const news: Node[] = []
    if (b.secretObjective) news.push(el('p', { className: 'op-note' }, el('b', {}, 'Secret objective: '), b.secretObjective))
    for (const n of b.breakingNews ?? []) news.push(el('p', { className: 'op-note' }, n))
    for (const p of b.incomingAllianceProposals) news.push(el('p', { className: 'op-note' }, `${faction(p.from)} offers an alliance. Propose one back to accept.`))
    for (const m of b.inbox.filter(m => m.turn >= this.shown - 1).slice(-4)) news.push(el('p', { className: 'op-note' }, el('b', {}, `${m.from === 'unknown' ? 'Intelligence' : faction(m.from)}: `), m.text))

    actionSelect.addEventListener('change', drawFields)
    this.host.replaceChildren(
      el('div', { className: 'op-title' }, `YOUR MOVE \u00b7 TURN ${this.shown}`),
      ...news,
      el('div', { className: 'op-build' }, actionSelect, fields, add),
      rule,
      list,
      error,
      end
    )
    drawFields()
    drawList()
  }
}
