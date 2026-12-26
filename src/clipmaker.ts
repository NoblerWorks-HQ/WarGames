import { el } from './dom.js'
import { clipAt, clipEvents, clipLength, highlights, INTRO_MS, stillAt } from './clipplan.js'
import { COUNTRY_TO_TERRITORY, type CountryGeoJSON } from './territories.js'
import type { GameEvent, GameState, TurnFrame, TurnResult } from './types.js'

const COLORS: Record<string, string> = { nato: '#3498db', russia: '#e74c3c', china: '#f1c40f' }
const FALLOUT = '#a4d63a'
/** Clips travel without the site around them, so each frame says it is not real news. */
const FOOTER = 'AI SIMULATION, NOT REAL NEWS  \u00b7  wargames.noblerworks.com'
/** 16:9 for X and YouTube; 9:16 for TikTok, Shorts and Reels. */
const SHAPES = { wide: { w: 1280, h: 720 }, tall: { w: 1080, h: 1920 } } as const
type Shape = keyof typeof SHAPES

/** Web Mercator, in degrees, so the clip has the same outlines as the game map. */
const mercY = (lat: number) => (-180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (Math.max(-80, Math.min(83, lat)) * Math.PI) / 360))
const ease = (t: number) => t * t * (3 - 2 * t)

/**
 * Turns one recorded turn into a short video, drawn on a canvas and recorded in the browser.
 * Nothing is uploaded: the file goes straight from this page to the person's downloads.
 */
export class ClipMaker {
  private paths: Map<string, Path2D> | null = null
  private inert: Path2D | null = null
  /** Bumped to call off a recording when the dialog closes or another starts. */
  private ticket = 0
  private url: string | null = null

  constructor(private modal: HTMLElement, private body: HTMLElement, private countries: () => CountryGeoJSON | null) {
    modal.addEventListener('click', e => {
      if (e.target === modal) this.close()
    })
  }

  private close() {
    this.ticket++
    if (this.url) URL.revokeObjectURL(this.url)
    this.url = null
    this.modal.classList.add('hidden')
  }

  open(state: GameState, turns: TurnResult[], at: number) {
    this.modal.classList.remove('hidden')
    const pick = el('select', { className: 'load-select' })
    pick.setAttribute('aria-label', 'Turn to clip')
    pick.add(new Option(`Turn ${at} (on screen)`, String(at)))
    for (const h of highlights(turns)) pick.add(new Option(`Turn ${h.turn}: ${h.label.slice(0, 70)}`, String(h.turn)))
    const stage = el('div', { className: 'clip-stage' })
    const status = el('div', { className: 'setup-hint' }, 'Makes a short video on this computer. Nothing is uploaded.')
    status.setAttribute('role', 'status')
    const result = el('div', { className: 'summary-actions' })
    const make = async (shape: Shape) => {
      result.replaceChildren()
      try {
        const file = await this.record(state, turns, Number(pick.value), shape, stage, status)
        if (!file) return
        if (this.url) URL.revokeObjectURL(this.url)
        this.url = URL.createObjectURL(file)
        stage.replaceChildren(el('video', { src: this.url, controls: true, loop: true, autoplay: true, muted: true }))
        status.textContent = `Done: ${(file.size / 1e6).toFixed(1)} MB.`
        result.replaceChildren(el('a', { className: 'btn btn-start', href: this.url, download: `wargames-turn-${pick.value}-${shape}.${file.type.includes('mp4') ? 'mp4' : 'webm'}` }, 'DOWNLOAD'))
      } catch (err) {
        status.textContent = err instanceof Error ? err.message : 'The clip could not be made.'
      }
    }
    /** One 1280x720 picture of the turn's biggest moment, for a post or a link preview. */
    const still = async () => {
      this.ticket++
      result.replaceChildren()
      if (!this.build()) {
        status.textContent = 'The map is still loading. Try again in a moment.'
        return
      }
      const i = turns.findIndex(t => t.turn === Number(pick.value))
      const canvas = el('canvas', { width: SHAPES.wide.w, height: SHAPES.wide.h })
      stage.replaceChildren(canvas)
      const events = clipEvents(turns[i])
      this.draw(canvas.getContext('2d')!, 'wide', state, turns[i - 1]?.frame ?? turns[i].frame!, turns[i], events, stillAt(events))
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88))
      if (!blob) return
      if (this.url) URL.revokeObjectURL(this.url)
      this.url = URL.createObjectURL(blob)
      status.textContent = `Done: ${Math.round(blob.size / 1000)} kB.`
      result.replaceChildren(el('a', { className: 'btn btn-start', href: this.url, download: `wargames-turn-${pick.value}.jpg` }, 'DOWNLOAD'))
    }
    this.body.replaceChildren(
      el('div', { className: 'summary-header' }, el('div', { className: 'summary-title' }, 'MAKE A CLIP')),
      pick,
      stage,
      status,
      result,
      el('div', { className: 'summary-actions' },
        el('button', { className: 'btn', type: 'button', onclick: () => void make('wide') }, 'WIDE (X, YOUTUBE)'),
        el('button', { className: 'btn', type: 'button', onclick: () => void make('tall') }, 'TALL (TIKTOK, SHORTS)'),
        el('button', { className: 'btn', type: 'button', onclick: () => void still() }, 'STILL IMAGE'),
        el('button', { className: 'btn', type: 'button', onclick: () => this.close() }, 'CLOSE'))
    )
  }

  private build(): boolean {
    if (this.paths) return true
    const geo = this.countries()
    if (!geo) return false
    this.paths = new Map()
    this.inert = new Path2D()
    for (const feature of geo.features) {
      if (feature.properties.name === 'Antarctica') continue
      const territory = COUNTRY_TO_TERRITORY[feature.properties.name]
      let path = this.inert
      if (territory) {
        path = this.paths.get(territory) ?? new Path2D()
        this.paths.set(territory, path)
      }
      const polys = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates
      for (const poly of polys) {
        for (const ring of poly) {
          ring.forEach(([lng, lat], i) => (i ? path.lineTo(lng, mercY(lat)) : path.moveTo(lng, mercY(lat))))
          path.closePath()
        }
      }
    }
    return true
  }

  private async record(state: GameState, turns: TurnResult[], turn: number, shape: Shape, stage: HTMLElement, status: HTMLElement): Promise<Blob | null> {
    const ticket = ++this.ticket
    if (!this.build()) throw new Error('The map is still loading. Try again in a moment.')
    if (typeof MediaRecorder === 'undefined') throw new Error('This browser cannot record video.')
    const type = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t))
    if (!type) throw new Error('This browser cannot record video.')
    const i = turns.findIndex(t => t.turn === turn)
    const now = turns[i]
    const events = clipEvents(now)
    const length = clipLength(events)
    const { w, h } = SHAPES[shape]
    const canvas = el('canvas', { width: w, height: h })
    stage.replaceChildren(canvas)
    const ctx = canvas.getContext('2d')!
    const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 6_000_000 })
    const parts: Blob[] = []
    recorder.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
    const finished = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve()
      recorder.onerror = () => reject(new Error('Recording failed.'))
    })
    this.draw(ctx, shape, state, turns[i - 1]?.frame ?? now.frame!, now, events, 0)
    recorder.start()
    const began = performance.now()
    await new Promise<void>(resolve => {
      const step = () => {
        const ms = performance.now() - began
        if (ticket !== this.ticket || ms >= length) return resolve()
        this.draw(ctx, shape, state, turns[i - 1]?.frame ?? now.frame!, now, events, ms)
        status.textContent = `Recording: ${Math.ceil((length - ms) / 1000)}s left. Keep this tab open.`
        requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    })
    recorder.stop()
    await finished
    return ticket === this.ticket ? new Blob(parts, { type: type.split(';')[0] }) : null
  }

  /** One frame of the clip, `ms` in. */
  private draw(ctx: CanvasRenderingContext2D, shape: Shape, state: GameState, before: TurnFrame, turn: TurnResult, events: GameEvent[], ms: number) {
    const { w, h } = SHAPES[shape]
    const tall = shape === 'tall'
    const map = state.map.territories
    const { done, playing, t } = clipAt(events, ms)
    const over = done === events.length && !playing && ms > INTRO_MS
    const struck = new Set(events.slice(0, done).map(e => e.to).filter(Boolean))
    // An event's land changes hands once that event has played; the rest settles at the end
    const landNow = (id: string) => (over || struck.has(id) ? turn.frame!.territories[id] : before.territories[id]) ?? map[id]

    // Camera: the whole world when wide; when tall, a slice that follows the action
    const top = tall ? 330 : 84
    const mapH = tall ? 1130 : h - 84 - 130
    let scale = w / 345
    let cx = 7.5
    let cy = mercY(28)
    if (tall) {
      scale = mapH / 175
      const at = (e: GameEvent | undefined) => (e?.to && map[e.to] ? map[e.to].lng : null)
      const from = at(events[Math.max(0, done - 1)]) ?? at(events[0]) ?? 20
      const to = playing ? (at(playing) ?? from) : from
      const half = w / scale / 2
      cx = Math.max(-170 + half, Math.min(185 - half, from + (to - from) * ease(Math.min(1, t * 2.5))))
      cy = mercY(30)
    }
    const px = (id: string): [number, number] => [w / 2 + (map[id].lng - cx) * scale, top + mapH / 2 + (mercY(map[id].lat) - cy) * scale]

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#05080d'
    ctx.fillRect(0, 0, w, h)

    // Land
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, top, w, mapH)
    ctx.clip()
    ctx.translate(w / 2, top + mapH / 2)
    ctx.scale(scale, scale)
    ctx.translate(-cx, -cy)
    ctx.lineWidth = 1 / scale
    ctx.fillStyle = '#14181d'
    ctx.fill(this.inert!, 'evenodd')
    for (const [id, path] of this.paths!) {
      const land = landNow(id)
      const color = land.fallout ? FALLOUT : (COLORS[land.owner ?? ''] ?? '#6a6a6a')
      ctx.globalAlpha = land.owner || land.fallout ? 0.42 : 0.24
      ctx.fillStyle = color
      ctx.fill(path, 'evenodd')
      ctx.globalAlpha = land.owner || land.fallout ? 0.9 : 0.5
      ctx.strokeStyle = color
      ctx.stroke(path)
    }
    ctx.globalAlpha = 1
    ctx.restore()

    const font = (size: number, weight = 700) => `${weight} ${size}px Orbitron, "Segoe UI", system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    // Armies
    const armies = over ? turn.frame!.factions : before.factions
    for (const id of Object.keys(map)) {
      const [x, y] = px(id)
      if (y < top || y > top + mapH) continue
      const here = Object.entries(armies).map(([fid, f]) => [fid, f.units.filter(u => u.territory === id).length] as const).filter(([, n]) => n)
      const r = tall ? 20 : 10
      here.forEach(([fid, n], k) => {
        const bx = x + (k - (here.length - 1) / 2) * r * 2.1
        ctx.fillStyle = COLORS[fid]
        ctx.beginPath()
        ctx.arc(bx, y, r, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#05080d'
        ctx.font = font(r * 1.15)
        ctx.fillText(String(n), bx, y + 1)
      })
      if (landNow(id).fallout) {
        ctx.fillStyle = FALLOUT
        ctx.font = `${tall ? 54 : 28}px system-ui, sans-serif`
        ctx.fillText('\u2622', x, y - (tall ? 46 : 24))
      }
    }

    if (playing) this.drawEvent(ctx, playing, t, map, px, tall ? 2 : 1, w, h)

    // Header
    ctx.fillStyle = '#e8eef5'
    ctx.font = font(tall ? 68 : 34)
    ctx.fillText('WORLD WAR III', w / 2, tall ? 130 : 30)
    ctx.fillStyle = '#8fa3b8'
    ctx.font = font(tall ? 36 : 18, 500)
    ctx.fillText(`TURN ${turn.turn} OF ${state.game.maxTurns}  \u00b7  THREE AIs, ONE MAP`, w / 2, tall ? 215 : 62)

    // Who plays whom
    const seats = Object.keys(state.factions)
    const y0 = tall ? 280 : h - 118
    seats.forEach((fid, k) => {
      const seat = state.game.seats?.[fid]
      ctx.fillStyle = COLORS[fid]
      ctx.font = font(tall ? 28 : 15)
      const name = { nato: 'NATO', russia: 'RUSSIA', china: 'CHINA' }[fid] ?? fid
      ctx.fillText(`${name}${seat ? ` = ${seat.model.replace(/^claude-/, '').toUpperCase().slice(0, 18)}` : ''}`, (w * (k + 0.5)) / seats.length, y0)
    })

    // Caption
    const latest = playing ?? events[done - 1]
    const caption = latest ? latest.description.replace(/ \(roll: -?\d+\)/, '') : (turn.narrative ?? '').replace(/[*_]/g, '').replace(/^\s*BREAKING( NEWS)?\s*[:!-]\s*/i, '')
    ctx.fillStyle = '#ffffff'
    const size = tall ? 48 : 24
    ctx.font = font(size, 600)
    const lines = wrap(ctx, caption, w * 0.9, tall ? 5 : 2)
    lines.forEach((line, k) => ctx.fillText(line, w / 2, (tall ? 1530 : h - 82) + k * size * 1.25))
    ctx.fillStyle = '#8fa3b8'
    ctx.font = font(tall ? 34 : 15, 500)
    ctx.fillText(FOOTER, w / 2, h - (tall ? 70 : 16))
  }

  private drawEvent(ctx: CanvasRenderingContext2D, e: GameEvent, t: number, map: GameState['map']['territories'], px: (id: string) => [number, number], k: number, w: number, h: number) {
    if (!e.to || !map[e.to]) return
    const [x, y] = px(e.to)
    const nuke = e.type === 'nuke'
    const color = nuke ? '#ff8800' : (COLORS[e.faction] ?? '#ffffff')
    const fly = e.from && map[e.from] && e.from !== e.to ? 0.5 : 0
    if (fly) {
      const [ax, ay] = px(e.from!)
      const u = ease(Math.min(1, t / fly))
      const mx = (ax + x) / 2
      const my = (ay + y) / 2 - Math.hypot(x - ax, y - ay) * 0.22
      ctx.strokeStyle = nuke ? '#ff4400' : '#ffffff'
      ctx.lineWidth = (nuke ? 5 : 3) * k
      ctx.globalAlpha = t < fly ? 0.9 : Math.max(0, 0.9 - (t - fly) * 2.5)
      ctx.beginPath()
      ctx.moveTo(ax, ay)
      const at = (v: number): [number, number] => [(1 - v) ** 2 * ax + 2 * (1 - v) * v * mx + v * v * x, (1 - v) ** 2 * ay + 2 * (1 - v) * v * my + v * v * y]
      for (let v = 0; v <= u; v += 0.02) ctx.lineTo(...at(v))
      ctx.stroke()
      ctx.globalAlpha = 1
      if (t < fly) {
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(...at(u), (nuke ? 11 : 7) * k, 0, Math.PI * 2)
        ctx.fill()
        return
      }
    }
    // Impact: rings from the target; a nuke also flashes the screen
    const u = (t - fly) / (1 - fly)
    if (nuke && u < 0.35) {
      ctx.fillStyle = `rgba(255,240,210,${0.8 * (1 - u / 0.35)})`
      ctx.fillRect(0, 0, w, h)
    }
    const reach = (nuke ? 120 : 42) * k
    for (const lag of nuke ? [0, 0.15, 0.3] : [0, 0.2]) {
      const v = (u - lag) / (1 - lag)
      if (v <= 0) continue
      ctx.globalAlpha = 1 - v
      ctx.strokeStyle = color
      ctx.lineWidth = (nuke ? 6 : 3) * k
      ctx.beginPath()
      ctx.arc(x, y, 6 + ease(v) * reach, 0, Math.PI * 2)
      ctx.stroke()
    }
    if (nuke) {
      ctx.globalAlpha = Math.max(0, 0.75 - u * 0.75)
      ctx.fillStyle = '#ffb347'
      ctx.beginPath()
      ctx.arc(x, y, ease(Math.min(1, u * 2)) * reach * 0.55, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }
}

/** Break text into at most `max` lines that fit, ending the last with an ellipsis if there is more. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width <= width || !line) {
      line = next
      continue
    }
    lines.push(line)
    line = word
    if (lines.length === max) {
      lines[max - 1] += '...'
      return lines
    }
  }
  if (line) lines.push(line)
  return lines
}
