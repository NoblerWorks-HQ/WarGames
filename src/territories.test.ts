import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { COUNTRY_TO_TERRITORY, TERRITORY_COUNTRIES, splitCountries, type CountryGeoJSON } from './territories.js'

const read = (...p: string[]) => JSON.parse(readFileSync(join(__dirname, '..', ...p), 'utf8'))
const world = Object.keys(read('game', 'initial-world.json').map.territories).sort()
const geo: CountryGeoJSON = read('public', 'countryborders.json')
splitCountries(geo)
const names = new Set(geo.features.map(f => f.properties.name))

describe('territory table', () => {
  it('draws exactly the territories the game has', () => {
    expect(Object.keys(TERRITORY_COUNTRIES).sort()).toEqual(world)
  })
  it('names only countries the GeoJSON has', () => {
    expect(Object.values(TERRITORY_COUNTRIES).flat().filter(c => !names.has(c))).toEqual([])
  })
  it('gives each country to one territory only', () => {
    const all = Object.values(TERRITORY_COUNTRIES).flat()
    expect(new Set(all).size).toBe(all.length)
  })
  it('splits Russia at the Urals, keeping the far east (past 180) in Siberia', () => {
    const lngs = (name: string) => {
      const g = geo.features.find(f => f.properties.name === name)!.geometry as GeoJSON.MultiPolygon
      return g.coordinates.flatMap(p => p[0].map(c => c[0]))
    }
    expect(Math.max(...lngs('Russia (West)'))).toBeLessThanOrEqual(60)
    expect(Math.min(...lngs('Russia (West)'))).toBeGreaterThan(0)
    expect(COUNTRY_TO_TERRITORY['Russia (Siberia)']).toBe('siberia')
    expect(Math.max(...lngs('Russia (Siberia)'))).toBeGreaterThan(170)
  })
})
