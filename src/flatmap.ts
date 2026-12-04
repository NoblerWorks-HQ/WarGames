import * as L from 'leaflet'
import type { GameState, GameEvent } from './types.js'
import type { EffectHost, LocalEffect, NukeBlast } from './effects/types.js'
import { spawnCaptureImpact, spawnCombatImpact, spawnNukeBlast } from './effects/impacts.js'
import { spawnLocalEffect } from './effects/local.js'
import { splitUnitedStates } from './clip.js'

// Faction colors
const FACTION_COLORS: Record<string, string> = {
  nato: '#3498db',     // Blue
  russia: '#e74c3c',   // Red
  china: '#f1c40f'     // Yellow
}

const NEUTRAL_COLOR = '#555555'

// Map game territories to GeoJSON country names
const TERRITORY_COUNTRIES: Record<string, string[]> = {
  // The GeoJSON has one United States feature; splitUS() cuts it into these three at load.
  // No game territory covers Canada or Greenland, so they are not drawn.
  alaska: ['United States (Alaska)'],
  western_na: ['United States (West)'],
  eastern_na: ['United States (East)'],
  central_america: ['Mexico', 'Guatemala', 'Belize', 'Honduras', 'El Salvador', 'Nicaragua', 'Costa Rica', 'Panama', 'Cuba', 'Jamaica', 'Haiti', 'Dominican Republic', 'Puerto Rico', 'The Bahamas'],
  amazonia: ['Brazil', 'Venezuela', 'Colombia', 'Guyana', 'Suriname', 'French Guiana', 'Ecuador'],
  andes: ['Peru', 'Bolivia', 'Chile'],
  patagonia: ['Argentina', 'Paraguay', 'Uruguay', 'Falkland Islands'],
  scandinavia: ['Norway', 'Sweden', 'Finland', 'Iceland', 'Denmark'],
  western_europe: ['France', 'Germany', 'United Kingdom', 'Ireland', 'Belgium', 'Netherlands', 'Luxembourg', 'Switzerland', 'Austria'],
  eastern_europe: ['Poland', 'Ukraine', 'Belarus', 'Czech Republic', 'Slovakia', 'Hungary', 'Romania', 'Moldova', 'Lithuania', 'Latvia', 'Estonia'],
  mediterranean: ['Italy', 'Spain', 'Portugal', 'Greece', 'Croatia', 'Albania', 'Montenegro', 'Bosnia and Herzegovina', 'Republic of Serbia', 'Macedonia', 'Slovenia', 'Bulgaria', 'Cyprus', 'Malta'],
  north_africa: ['Morocco', 'Algeria', 'Tunisia', 'Libya', 'Egypt', 'Western Sahara', 'Mauritania'],
  central_africa: ['Nigeria', 'Cameroon', 'Chad', 'Central African Republic', 'Democratic Republic of the Congo', 'Republic of the Congo', 'Gabon', 'Equatorial Guinea', 'Niger', 'Mali', 'Burkina Faso', 'Senegal', 'Gambia', 'Guinea', 'Guinea Bissau', 'Sierra Leone', 'Liberia', 'Ivory Coast', 'Ghana', 'Togo', 'Benin', 'Eritrea', 'Djibouti', 'Somalia', 'Somaliland', 'Ethiopia', 'South Sudan', 'Sudan', 'Kenya', 'Uganda', 'Rwanda', 'Burundi', 'United Republic of Tanzania'],
  south_africa: ['South Africa', 'Namibia', 'Botswana', 'Zimbabwe', 'Mozambique', 'Madagascar', 'Zambia', 'Malawi', 'Angola', 'Swaziland', 'Lesotho'],
  siberia: ['Russia'],
  central_asia: ['Kazakhstan', 'Uzbekistan', 'Turkmenistan', 'Kyrgyzstan', 'Tajikistan', 'Afghanistan', 'Iran', 'Iraq', 'Syria', 'Turkey', 'Georgia', 'Armenia', 'Azerbaijan', 'Saudi Arabia', 'Yemen', 'Oman', 'United Arab Emirates', 'Qatar', 'Kuwait', 'Jordan', 'Israel', 'Lebanon', 'West Bank', 'Northern Cyprus'],
  east_asia: ['China', 'Japan', 'South Korea', 'North Korea', 'Mongolia', 'Taiwan'],
  south_asia: ['India', 'Pakistan', 'Bangladesh', 'Nepal', 'Bhutan', 'Sri Lanka', 'Myanmar', 'Thailand', 'Laos', 'Cambodia', 'Vietnam'],
  indonesia: ['Indonesia', 'Malaysia', 'Philippines', 'Papua New Guinea', 'Brunei', 'East Timor', 'Solomon Islands', 'New Caledonia', 'Vanuatu', 'Fiji'],
  australia: ['Australia', 'New Zealand']
}

// Reverse lookup: country name -> territory ID
const COUNTRY_TO_TERRITORY: Record<string, string> = {}
for (const [tId, countries] of Object.entries(TERRITORY_COUNTRIES)) {
  for (const country of countries) {
    COUNTRY_TO_TERRITORY[country] = tId
  }
}

interface AnimatedArc {
  trail: L.Polyline
  head: L.CircleMarker
  points: [number, number][]
  currentStep: number
  type: string
  cancelled: boolean
  // Glow ring that follows the head (nukes only)
  nukeGlow?: L.CircleMarker
  // Attacker's color, used for the impact effect
  factionColor?: string
}

type CountryGeoJSON = GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, { name: string }>

export class FlatMap {
  private map: L.Map
  private geojsonData: CountryGeoJSON | null = null
  private countryLayers: Map<string, L.GeoJSON> = new Map()
  private territoryMarkers: Map<string, L.CircleMarker> = new Map()
  private territoryLabels: Map<string, L.Marker> = new Map()
  private unitMarkers: Map<string, L.Marker> = new Map()
  private arcLayer: L.LayerGroup
  private activeArcs: AnimatedArc[] = []
  private activeBlasts: NukeBlast[] = []
  private activeEffects: LocalEffect[] = []
  private pendingImpacts = 0
  private lastTurn = -1
  private animFrame = 0
  private pendingState: GameState | null = null
  // What effects in src/effects/ see of this map
  private effectHost: EffectHost

  constructor(container: HTMLElement) {
    this.map = L.map(container, {
      center: [20, 10],
      zoom: 2,
      zoomSnap: 0.1,
      maxZoom: 6,
      zoomControl: false,
      attributionControl: false,
      worldCopyJump: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      touchZoom: false,
      boxZoom: false,
      keyboard: false
    })

    // No basemap tiles: Carto's free dark tiles now need an API key and watermark every tile.
    // The country GeoJSON below draws all the land; #globe-container's background is the ocean.

    // Fill container edge-to-edge
    this.fitMapToContainer()

    new ResizeObserver(() => {
      this.map.invalidateSize()
      this.fitMapToContainer()
    }).observe(container)

    // Create layer for arcs and effects
    this.arcLayer = L.layerGroup().addTo(this.map)
    this.effectHost = {
      layer: this.arcLayer,
      frame: () => this.animFrame,
      addBlast: (blast) => { this.activeBlasts.push(blast) },
      addEffect: (effect) => { this.activeEffects.push(effect) }
    }

    // Load GeoJSON for country borders
    this.loadGeoJSON()

    // Start animation loop
    this.animate()
  }

  private fitMapToContainer() {
    const size = this.map.getSize()
    if (size.x === 0 || size.y === 0) return

    // Fit the full world bounds into the container (contain mode)
    const bounds = L.latLngBounds([[-55, -165], [75, 180]])
    const zoom = this.map.getBoundsZoom(bounds, false)

    this.map.setView(bounds.getCenter(), zoom, { animate: false })
  }

  // Fix polygons that cross the antimeridian (e.g. Russia's far east)
  // by shifting far-west polygons (+360 lng) so they appear on the right side
  private fixAntimeridian(geojson: CountryGeoJSON) {
    const shiftRing = (ring: number[][]) => {
      for (const coord of ring) {
        coord[0] += 360
      }
    }

    for (const feature of geojson.features) {
      const geometry = feature.geometry
      if (!geometry || !geometry.coordinates) continue

      if (geometry.type === 'MultiPolygon') {
        for (const polygon of geometry.coordinates) {
          const ring = polygon[0]
          if (!ring || ring.length === 0) continue
          const avgLng = ring.reduce((sum: number, c: number[]) => sum + c[0], 0) / ring.length
          if (avgLng < -160) {
            for (const r of polygon) shiftRing(r)
          }
        }
      } else if (geometry.type === 'Polygon') {
        const ring = geometry.coordinates[0]
        if (ring && ring.length > 0) {
          const avgLng = ring.reduce((sum: number, c: number[]) => sum + c[0], 0) / ring.length
          if (avgLng < -160) {
            for (const r of geometry.coordinates) shiftRing(r)
          }
        }
      }
    }
  }

  // Replace the single United States feature with Alaska / West / East features the territory table can name
  private splitUS(geojson: CountryGeoJSON) {
    const i = geojson.features.findIndex(f => f.properties.name === 'United States of America')
    if (i < 0) return
    const parts = splitUnitedStates(geojson.features[i].geometry)
    const feature = (name: string, coordinates: number[][][][]) => ({
      type: 'Feature' as const,
      properties: { name },
      geometry: { type: 'MultiPolygon' as const, coordinates }
    })
    geojson.features.splice(i, 1,
      feature('United States (Alaska)', parts.alaska),
      feature('United States (West)', parts.western),
      feature('United States (East)', parts.eastern))
  }

  private async loadGeoJSON() {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}countryborders.json`)
      const geojson = (await res.json()) as CountryGeoJSON
      this.fixAntimeridian(geojson)
      this.splitUS(geojson)
      this.geojsonData = geojson
      // Re-render if state arrived before GeoJSON loaded
      if (this.pendingState) {
        this.render(this.pendingState)
        this.pendingState = null
      }
    } catch (err) {
      console.warn('Could not load country borders:', err)
    }
  }

  private animate() {
    requestAnimationFrame(() => this.animate())
    this.animFrame++

    // Animate active arcs
    const arcsToRemove: number[] = []
    for (let i = 0; i < this.activeArcs.length; i++) {
      const arc = this.activeArcs[i]
      if (arc.cancelled) continue

      if (arc.currentStep < arc.points.length) {
        // Update trail and head position
        arc.trail.setLatLngs(arc.points.slice(0, arc.currentStep + 1))
        arc.head.setLatLng(arc.points[arc.currentStep])
        // Move nuke glow with head
        if (arc.nukeGlow) arc.nukeGlow.setLatLng(arc.points[arc.currentStep])
        arc.currentStep++
      } else {
        // Arc complete - hold full arc visible, then spawn impact
        const target = arc.points[arc.points.length - 1]
        const impactDelay = arc.type === 'nuke' ? 1200 : 600
        this.pendingImpacts++
        setTimeout(() => {
          this.pendingImpacts = Math.max(0, this.pendingImpacts - 1)
          if (arc.cancelled) return
          if (arc.type === 'nuke') {
            spawnNukeBlast(this.effectHost, target)
          } else if (arc.type === 'combat' || arc.type === 'attack') {
            spawnCombatImpact(this.effectHost, target, arc.factionColor || '#ff3366')
          } else if (arc.type === 'capture') {
            spawnCaptureImpact(this.effectHost, target, arc.factionColor || '#ffffff')
          }
        }, impactDelay)
        // Remove arc trail after impact has had time to show
        setTimeout(() => {
          try {
            this.arcLayer.removeLayer(arc.trail)
            this.arcLayer.removeLayer(arc.head)
            if (arc.nukeGlow) this.arcLayer.removeLayer(arc.nukeGlow)
          } catch { /* already removed */ }
        }, impactDelay + 1500)
        arcsToRemove.push(i)
      }
    }

    // Remove completed arcs (reverse order)
    for (let i = arcsToRemove.length - 1; i >= 0; i--) {
      this.activeArcs.splice(arcsToRemove[i], 1)
    }

    // Animate nuke blasts
    const blastsToRemove: number[] = []
    for (let i = 0; i < this.activeBlasts.length; i++) {
      const blast = this.activeBlasts[i]
      const age = this.animFrame - blast.startTime
      const duration = 180 // frames

      const t = age / duration
      const scale = 1 + t * 15

      // Expand ring
      blast.ring.setRadius(scale * 50000)
      blast.ring.setStyle({ opacity: Math.max(0, 1 - t), fillOpacity: Math.max(0, 0.3 - t * 0.3) })

      // Flash fades
      blast.flash.setRadius(Math.max(10000, 80000 * (1 - t)))
      blast.flash.setStyle({ opacity: Math.max(0, 1 - t * 1.5) })

      if (age > duration) {
        try {
          this.arcLayer.removeLayer(blast.ring)
          this.arcLayer.removeLayer(blast.flash)
        } catch { /* already removed */ }
        blastsToRemove.push(i)
      }
    }
    for (let i = blastsToRemove.length - 1; i >= 0; i--) {
      this.activeBlasts.splice(blastsToRemove[i], 1)
    }

    // Animate local effects
    const effectsToRemove: number[] = []
    for (let i = 0; i < this.activeEffects.length; i++) {
      const effect = this.activeEffects[i]
      const age = this.animFrame - effect.startTime
      const t = Math.min(age / effect.duration, 1)
      effect.update(t)
      if (age > effect.duration) {
        for (const el of effect.elements) {
          try { this.arcLayer.removeLayer(el) } catch { /* already removed */ }
        }
        effectsToRemove.push(i)
      }
    }
    for (let i = effectsToRemove.length - 1; i >= 0; i--) {
      this.activeEffects.splice(effectsToRemove[i], 1)
    }

  }

  stopCamera() {}

  reset() {

    // Clear all animations
    this.activeArcs.forEach(arc => {
      try {
        this.arcLayer.removeLayer(arc.trail)
        this.arcLayer.removeLayer(arc.head)
        if (arc.nukeGlow) this.arcLayer.removeLayer(arc.nukeGlow)
      } catch { /* already removed */ }
    })
    this.activeArcs = []
    this.activeBlasts.forEach(b => {
      try { this.arcLayer.removeLayer(b.ring); this.arcLayer.removeLayer(b.flash) } catch { /* already removed */ }
    })
    this.activeBlasts = []
    this.activeEffects.forEach(e => {
      for (const el of e.elements) { try { this.arcLayer.removeLayer(el) } catch { /* already removed */ } }
    })
    this.activeEffects = []

    // Clear map layers
    this.countryLayers.forEach(layer => this.map.removeLayer(layer))
    this.countryLayers.clear()
    this.territoryMarkers.forEach(marker => this.map.removeLayer(marker))
    this.territoryMarkers.clear()
    this.territoryLabels.forEach(label => this.map.removeLayer(label))
    this.territoryLabels.clear()

    // Reset state
    this.lastTurn = -1
    this.pendingRender = null
    this.pendingImpacts = 0

    // Return to overview
    this.fitMapToContainer()
  }

  private spawnEventArcs(events: GameEvent[], state: GameState) {
    for (const event of events) {
      if (!event.from || !event.to) continue
      const fromTerritory = state.map.territories[event.from]
      const toTerritory = state.map.territories[event.to]
      if (!fromTerritory || !toTerritory) continue

      // Build arc path - subtle curve perpendicular to the travel direction
      const points: [number, number][] = []
      const steps = 80
      const dlat = toTerritory.lat - fromTerritory.lat
      const dlng = toTerritory.lng - fromTerritory.lng
      const dist = Math.sqrt(dlat * dlat + dlng * dlng)
      // Perpendicular direction for the curve (rotated 90 degrees)
      const perpLat = -dlng / (dist || 1)
      const perpLng = dlat / (dist || 1)
      // Arc height scales with distance but stays subtle
      const arcHeight = Math.min(dist * 0.08, 3)
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const lat = fromTerritory.lat + dlat * t
        const lng = fromTerritory.lng + dlng * t
        const offset = Math.sin(t * Math.PI) * arcHeight
        points.push([lat + perpLat * offset, lng + perpLng * offset])
      }

      // Determine head color based on event type (trail is always white for visibility)
      let headColor: string
      let weight = 2
      if (event.type === 'nuke') {
        headColor = '#ff8800'
        weight = 4
      } else if (event.type === 'combat' || event.type === 'attack') {
        headColor = '#ff3366'
        weight = 3
      } else if (event.type === 'capture') {
        headColor = FACTION_COLORS[event.faction] || '#ffaa00'
        weight = 3
      } else if (event.type === 'trade') {
        headColor = '#00ff88'
      } else if (event.type === 'diplomacy') {
        headColor = '#aa66ff'
      } else {
        headColor = FACTION_COLORS[event.faction] || '#ffffff'
      }

      const isNuke = event.type === 'nuke'

      // Nuke warning - full screen overlay
      if (isNuke) {
        const overlay = document.createElement('div')
        overlay.className = 'nuke-warning-overlay'
        overlay.innerHTML = '<div class="nuke-warning-content">&#9762;<div class="nuke-warning-text">NUCLEAR LAUNCH DETECTED</div></div>'
        document.body.appendChild(overlay)
        setTimeout(() => overlay.remove(), 2500)
      }

      // Create trail polyline - WHITE for visibility against all territory colors
      const trail = L.polyline([], {
        color: isNuke ? '#ff4400' : '#ffffff',
        weight: isNuke ? 5 : weight,
        opacity: isNuke ? 0.9 : 0.8,
        dashArray: isNuke ? undefined : '8, 4'
      }).addTo(this.arcLayer)

      // Create moving head (colored by event type)
      const head = L.circleMarker(points[0], {
        radius: isNuke ? 14 : 6,
        color: isNuke ? '#ffffff' : headColor,
        fillColor: isNuke ? '#ffaa00' : headColor,
        fillOpacity: 1,
        weight: isNuke ? 3 : 2
      }).addTo(this.arcLayer)

      // Nuke gets a glow ring around the head
      let nukeGlow: L.CircleMarker | undefined
      if (isNuke) {
        nukeGlow = L.circleMarker(points[0], {
          radius: 22,
          color: '#ff4400',
          fillColor: '#ff8800',
          fillOpacity: 0.15,
          weight: 1,
          opacity: 0.5
        }).addTo(this.arcLayer)
      }

      const arcObj: AnimatedArc = {
        trail,
        head,
        points,
        currentStep: 0,
        type: event.type,
        cancelled: false,
        // Tracked so the glow moves with the head in the arc loop
        nukeGlow,
        factionColor: FACTION_COLORS[event.faction] || headColor
      }
      this.activeArcs.push(arcObj)
    }
  }

  // ── In-place animation spawners ──

  private spawnLocalEffects(events: GameEvent[], state: GameState) {
    for (const event of events) {
      if (event.from || !event.to) continue // skip arc events and events with no territory
      const territory = state.map.territories[event.to]
      if (!territory) continue
      const pos: [number, number] = [territory.lat, territory.lng]
      const factionColor = FACTION_COLORS[event.faction] || '#ffffff'
      spawnLocalEffect(this.effectHost, event.type, pos, factionColor)
    }
  }


  private isAnimating(): boolean {
    return this.activeArcs.length > 0 || this.activeBlasts.length > 0 || this.activeEffects.length > 0 || this.pendingImpacts > 0
  }

  hasActiveAnimations(): boolean {
    return this.isAnimating()
  }

  private pendingRender: GameState | null = null

  render(state: GameState) {
    if (!this.geojsonData) {
      this.pendingState = state
      return
    }


    // Build territory ownership map
    const territoryOwners: Record<string, string | null> = {}
    for (const [tId, territory] of Object.entries(state.map.territories)) {
      territoryOwners[tId] = territory.owner
    }

    // Update existing country layers in-place or create new ones
    for (const feature of this.geojsonData.features) {
      const countryName = feature.properties.name
      const territoryId = COUNTRY_TO_TERRITORY[countryName]
      if (!territoryId) {
        // Land no territory covers (Canada, Greenland...) is drawn once as plain ground, never owned,
        // so the map has no holes now that basemap tiles are gone. Antarctica stays off the board.
        if (countryName !== 'Antarctica' && !this.countryLayers.has(countryName)) {
          const inert = { fillColor: NEUTRAL_COLOR, fillOpacity: 0.12, color: '#4a4a4a', weight: 0.5, opacity: 0.5, interactive: false }
          this.countryLayers.set(countryName, L.geoJSON(feature, { style: inert, interactive: false }).addTo(this.map))
        }
        continue
      }

      const owner = territoryOwners[territoryId]
      const color = owner ? FACTION_COLORS[owner] : NEUTRAL_COLOR
      const newStyle = {
        fillColor: color,
        // Neutral land is a touch brighter now that no basemap tiles draw it underneath
        fillOpacity: owner ? 0.35 : 0.22,
        color: owner ? color : '#6a6a6a',
        weight: owner ? 1.5 : 0.6,
        opacity: owner ? 0.8 : 0.6
      }

      const existing = this.countryLayers.get(countryName)
      if (existing) {
        // Update style in-place - no remove/re-add flicker
        existing.setStyle(newStyle)
      } else {
        const layer = L.geoJSON(feature, { style: newStyle }).addTo(this.map)
        this.countryLayers.set(countryName, layer)
      }
    }

    // Build unit count per territory
    const unitMap: Record<string, { owner: string; count: number }[]> = {}
    for (const [factionId, faction] of Object.entries(state.factions)) {
      for (const unit of faction.units) {
        if (!unitMap[unit.territory]) unitMap[unit.territory] = []
        const existing = unitMap[unit.territory].find(u => u.owner === factionId)
        if (existing) existing.count++
        else unitMap[unit.territory].push({ owner: factionId, count: 1 })
      }
    }

    // Territory center markers - update in-place or create
    for (const [tId, territory] of Object.entries(state.map.territories)) {
      const existingMarker = this.territoryMarkers.get(tId)
      if (existingMarker) {
        // Update existing marker
        existingMarker.setRadius(territory.owner ? 5 : 4)
        // Update tooltip
        const units = unitMap[tId]
        const unitCount = units ? units.reduce((sum, u) => sum + u.count, 0) : 0
        existingMarker.unbindTooltip()
        existingMarker.bindTooltip(`
          <div class="territory-tooltip">
            <strong>${territory.name}</strong><br/>
            ${territory.owner ? `Owner: ${state.factions[territory.owner]?.name || territory.owner}` : 'Neutral'}<br/>
            Terrain: ${territory.terrain}<br/>
            Units: ${unitCount}${territory.fortified ? ' (Fortified)' : ''}
            ${territory.mercenaries ? `<br/>Mercenaries: ${territory.mercenaries}` : ''}
          </div>
        `, { direction: 'top', offset: [0, -10], className: 'map-tooltip' })

        // Update fortification indicator
        const existingFort = this.territoryMarkers.get(`${tId}-fort`)
        if (territory.fortified && !existingFort) {
          const fort = L.circleMarker([territory.lat, territory.lng], {
            radius: 12, color: '#ffffff', fillColor: 'transparent', fillOpacity: 0,
            weight: 2, dashArray: '4, 4'
          }).addTo(this.map)
          this.territoryMarkers.set(`${tId}-fort`, fort)
        } else if (!territory.fortified && existingFort) {
          this.map.removeLayer(existingFort)
          this.territoryMarkers.delete(`${tId}-fort`)
        }
      } else {
        // Create new marker
        const marker = L.circleMarker([territory.lat, territory.lng], {
          radius: territory.owner ? 5 : 4,
          color: '#ffffff', fillColor: '#ffffff', fillOpacity: 0.8, weight: 1
        }).addTo(this.map)

        if (territory.fortified) {
          const fort = L.circleMarker([territory.lat, territory.lng], {
            radius: 12, color: '#ffffff', fillColor: 'transparent', fillOpacity: 0,
            weight: 2, dashArray: '4, 4'
          }).addTo(this.map)
          this.territoryMarkers.set(`${tId}-fort`, fort)
        }

        const units = unitMap[tId]
        const unitCount = units ? units.reduce((sum, u) => sum + u.count, 0) : 0
        marker.bindTooltip(`
          <div class="territory-tooltip">
            <strong>${territory.name}</strong><br/>
            ${territory.owner ? `Owner: ${state.factions[territory.owner]?.name || territory.owner}` : 'Neutral'}<br/>
            Terrain: ${territory.terrain}<br/>
            Units: ${unitCount}${territory.fortified ? ' (Fortified)' : ''}
            ${territory.mercenaries ? `<br/>Mercenaries: ${territory.mercenaries}` : ''}
          </div>
        `, { direction: 'top', offset: [0, -10], className: 'map-tooltip' })

        // Territory name label (only created once)
        const label = L.marker([territory.lat + 3, territory.lng], {
          icon: L.divIcon({
            className: 'territory-label',
            html: `<div style="color:#ffffff;font-family:Orbitron,monospace;font-size:8px;font-weight:700;letter-spacing:1px;text-transform:uppercase;white-space:nowrap;text-shadow:0 0 4px rgba(0,0,0,0.9),0 1px 2px rgba(0,0,0,0.9);text-align:center;">${territory.name}</div>`,
            iconSize: [120, 14],
            iconAnchor: [60, 7]
          })
        }).addTo(this.map)
        this.territoryLabels.set(tId, label)

        this.territoryMarkers.set(tId, marker)
      }
    }

    // Spawn event arcs and local effects for new turn
    if (state.recentEvents && state.game.turn !== this.lastTurn && state.game.turn > 0) {
      this.lastTurn = state.game.turn
      const events = state.recentEvents.filter(e => e.type !== 'invalid' && e.type !== 'forfeit')
      this.spawnEventArcs(events, state)
      this.spawnLocalEffects(events, state)
    }
  }
}
