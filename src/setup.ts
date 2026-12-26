import { el } from './dom.js'

const SEATS = ['nato', 'russia', 'china'] as const
const SEAT_NAMES: Record<string, string> = { nato: 'NATO', russia: 'Russia', china: 'China' }

interface Vendor { provider: string; configured: boolean; model: string }
interface ScenarioInfo { name: string; title: string; description: string; maxTurns: number; wildcards: boolean }
interface Estimate { calls: number; usd: number; unpriced: string[]; subscription: string[] }

export interface NewGame {
  scenario: string
  seats: Record<string, string>
  maxTurns: number
  seed?: string
  wildcards: boolean
  intervalMs: number
}

/** The NEW GAME screen: who sits where, which start, how long, and what it will roughly cost before anything is spent. */
export class SetupScreen {
  private estimateTicket = 0

  constructor(
    private modal: HTMLElement,
    private form: HTMLFormElement,
    /** Starts the game; resolves with the server's refusal, or null once it is under way. */
    private onStart: (game: NewGame) => Promise<string | null>
  ) {
    modal.addEventListener('click', e => {
      if (e.target === modal) this.close()
    })
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') this.close()
    })
  }

  close() {
    this.modal.classList.add('hidden')
  }

  async open(intervalMs: number) {
    this.modal.classList.remove('hidden')
    this.form.replaceChildren('Loading...')
    try {
      const [providers, scenarios] = await Promise.all([fetch('/api/providers').then(r => r.json()), fetch('/api/scenarios').then(r => r.json())])
      this.render(providers.vendors, providers.seats, scenarios.info, scenarios.current, intervalMs)
    } catch {
      this.form.replaceChildren('The game server is not answering. Is it running?')
    }
  }

  private render(vendors: Vendor[], defaults: Record<string, { provider: string; model: string }>, scenarios: ScenarioInfo[], current: string, intervalMs: number) {
    const field = (label: string, input: HTMLElement, hint = '') => el('label', { className: 'setup-field' }, el('span', { className: 'setup-label' }, label), input, ...(hint ? [el('span', { className: 'setup-hint' }, hint)] : []))

    // Seats
    const picks: Record<string, () => string> = {}
    const seatRows = SEATS.map(seat => {
      const select = el('select', { className: 'load-select' })
      select.setAttribute('aria-label', `Who plays ${SEAT_NAMES[seat]}`)
      select.add(new Option(`Server default (${defaults[seat].provider} ${defaults[seat].model})`, ''))
      select.add(new Option('You', 'human'))
      for (const v of vendors) {
        const o = new Option(v.configured ? `${v.provider} ${v.model}` : `${v.provider}: not set up`, v.provider)
        o.disabled = !v.configured
        select.add(o)
      }
      select.add(new Option('Another model...', 'custom'))
      const custom = el('input', { className: 'setup-custom hidden', maxLength: 120, spellcheck: false, placeholder: 'provider:model' })
      custom.setAttribute('aria-label', `Model for ${SEAT_NAMES[seat]}, as provider:model`)
      picks[seat] = () => (select.value === 'custom' ? custom.value.trim() : select.value)
      select.addEventListener('change', () => {
        custom.classList.toggle('hidden', select.value !== 'custom')
        // One person per game: taking a seat frees the one held before
        if (select.value === 'human') {
          for (const other of this.form.querySelectorAll<HTMLSelectElement>('.setup-seat select')) if (other !== select && other.value === 'human') other.value = ''
        }
      })
      return el('div', { className: `setup-seat ${seat}` }, el('span', { className: 'setup-seat-name' }, SEAT_NAMES[seat]), select, custom)
    })

    // Scenario cards
    const cards = scenarios.map(s => {
      const radio = el('input', { type: 'radio', name: 'scenario', value: s.name, checked: s.name === current })
      return el('label', { className: 'setup-card' }, radio, el('span', { className: 'setup-card-title' }, s.title), el('span', { className: 'setup-hint' }, s.description))
    })
    const scenario = () => this.form.querySelector<HTMLInputElement>('input[name=scenario]:checked')!.value

    const turns = el('input', { type: 'number', min: '5', max: '40', step: '1', value: String(scenarios.find(s => s.name === current)?.maxTurns ?? 20), required: true })
    const speed = el('input', { type: 'number', min: '5', max: '60', step: '5', value: String(Math.round(intervalMs / 1000)), required: true })
    const seed = el('input', { maxLength: 80, placeholder: 'random', spellcheck: false })
    const wildcards = el('input', { type: 'checkbox', checked: scenarios.find(s => s.name === current)?.wildcards ?? true })
    const estimate = el('div', { className: 'setup-estimate' })
    estimate.setAttribute('role', 'status')
    const error = el('div', { className: 'setup-error' })
    error.setAttribute('role', 'alert')
    const start = el('button', { className: 'btn btn-start', type: 'submit' }, 'START')

    const refresh = async () => {
      const ticket = ++this.estimateTicket
      const q = new URLSearchParams({ turns: turns.value })
      for (const s of SEATS) q.set(s, picks[s]())
      const res = await fetch(`/api/estimate?${q}`).catch(() => null)
      if (ticket !== this.estimateTicket) return
      const e: (Estimate & { error?: string }) | null = res && (await res.json().catch(() => null))
      if (!e || e.error) {
        estimate.textContent = e?.error ?? 'No cost estimate available.'
        return
      }
      const parts = [`Up to ${e.calls} AI calls.`]
      if (e.usd > 0) parts.push(`Roughly $${e.usd < 0.1 ? e.usd.toFixed(3) : e.usd.toFixed(2)} in API costs.`)
      if (e.subscription.length) parts.push(`${e.subscription.length} role${e.subscription.length > 1 ? 's' : ''} on your Claude plan, using its limits.`)
      if (e.unpriced.length) parts.push(`No known price for: ${e.unpriced.join(', ')}.`)
      estimate.textContent = parts.join(' ')
    }

    this.form.replaceChildren(
      el('div', { className: 'summary-header' }, el('div', { className: 'summary-title' }, 'NEW GAME')),
      el('div', { className: 'summary-section-title' }, 'WHO PLAYS'),
      ...seatRows,
      el('div', { className: 'setup-hint' }, 'Take a seat yourself and the other two keep their plans, stock and orders secret from you until the end.'),
      el('div', { className: 'summary-section-title' }, 'SCENARIO'),
      el('div', { className: 'setup-cards' }, ...cards),
      el('div', { className: 'summary-section-title' }, 'RULES'),
      el('div', { className: 'setup-grid' },
        field('Turns', turns, '5 to 40'),
        field('Seconds between turns', speed, '5 to 60'),
        field('Dice seed', seed, 'Same seed, same dice'),
        el('label', { className: 'setup-field setup-check' }, wildcards, el('span', {}, 'World events and secret objectives'))),
      estimate,
      error,
      el('div', { className: 'summary-actions' }, start, el('button', { className: 'btn', type: 'button', onclick: () => this.close() }, 'CANCEL'))
    )
    this.form.onchange = e => {
      const t = e.target as HTMLInputElement
      if (t.name === 'scenario') {
        const s = scenarios.find(x => x.name === t.value)!
        turns.value = String(s.maxTurns)
        wildcards.checked = s.wildcards
      }
      void refresh()
    }
    this.form.onsubmit = async e => {
      e.preventDefault()
      start.disabled = true
      error.textContent = ''
      const seats = Object.fromEntries(SEATS.map(s => [s, picks[s]()] as const).filter(([, v]) => v))
      const refused = await this.onStart({ scenario: scenario(), seats, maxTurns: Number(turns.value), ...(seed.value.trim() ? { seed: seed.value.trim() } : {}), wildcards: wildcards.checked, intervalMs: Number(speed.value) * 1000 })
      start.disabled = false
      if (refused) error.textContent = refused
      else this.close()
    }
    void refresh()
    this.form.querySelector('select')?.focus({ preventScroll: true })
    this.form.scrollTop = 0
  }
}
