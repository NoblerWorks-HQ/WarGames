// Which GeoJSON countries draw each game territory. Every territory in game/initial-world.json
// must appear here, or the map can never show who owns it (territories.test.ts checks this).
// The GeoJSON has one United States and one Russia feature; splitCountries() cuts them into the
// parenthesised names below at load. No territory covers Canada or Greenland: they are inert land.

import { splitRussia, splitUnitedStates } from './clip.js'

export const TERRITORY_COUNTRIES: Record<string, string[]> = {
  alaska: ['United States (Alaska)'],
  western_na: ['United States (West)'],
  eastern_na: ['United States (East)'],
  central_america: ['Mexico', 'Guatemala', 'Belize', 'Honduras', 'El Salvador', 'Nicaragua', 'Costa Rica', 'Panama', 'Cuba', 'Jamaica', 'Haiti', 'Dominican Republic', 'Puerto Rico', 'The Bahamas'],
  amazonia: ['Brazil'],
  andes: ['Argentina', 'Chile', 'Peru', 'Bolivia', 'Paraguay', 'Uruguay', 'Falkland Islands'],
  colombia_venezuela: ['Colombia', 'Venezuela', 'Ecuador', 'Guyana', 'Suriname', 'French Guiana', 'Trinidad and Tobago'],
  scandinavia: ['Norway', 'Sweden', 'Finland', 'Iceland', 'Denmark', 'Lithuania', 'Latvia', 'Estonia'],
  western_europe: ['France', 'Germany', 'United Kingdom', 'Ireland', 'Belgium', 'Netherlands', 'Luxembourg', 'Switzerland', 'Austria', 'Spain', 'Portugal', 'Italy', 'Malta'],
  eastern_europe: ['Poland', 'Belarus', 'Czech Republic', 'Slovakia', 'Hungary', 'Romania', 'Moldova', 'Croatia', 'Albania', 'Montenegro', 'Bosnia and Herzegovina', 'Republic of Serbia', 'Kosovo', 'Macedonia', 'Slovenia', 'Bulgaria'],
  ukraine: ['Ukraine'],
  mediterranean: ['Turkey', 'Greece', 'Cyprus', 'Northern Cyprus'],
  middle_east: ['Saudi Arabia', 'Yemen', 'Oman', 'United Arab Emirates', 'Qatar', 'Kuwait', 'Jordan', 'Israel', 'Lebanon', 'West Bank', 'Iraq', 'Syria'],
  north_africa: ['Morocco', 'Algeria', 'Tunisia', 'Libya', 'Egypt', 'Western Sahara', 'Mauritania'],
  central_africa: ['Nigeria', 'Cameroon', 'Chad', 'Central African Republic', 'Democratic Republic of the Congo', 'Republic of the Congo', 'Gabon', 'Equatorial Guinea', 'Niger', 'Mali', 'Burkina Faso', 'Senegal', 'Gambia', 'Guinea', 'Guinea Bissau', 'Sierra Leone', 'Liberia', 'Ivory Coast', 'Ghana', 'Togo', 'Benin', 'Eritrea', 'Djibouti', 'Somalia', 'Somaliland', 'Ethiopia', 'South Sudan', 'Sudan', 'Kenya', 'Uganda', 'Rwanda', 'Burundi', 'United Republic of Tanzania'],
  south_africa: ['South Africa', 'Namibia', 'Botswana', 'Zimbabwe', 'Mozambique', 'Madagascar', 'Zambia', 'Malawi', 'Angola', 'Swaziland', 'Lesotho'],
  siberia: ['Russia (Siberia)'],
  western_russia: ['Russia (West)'],
  central_asia: ['Kazakhstan', 'Uzbekistan', 'Turkmenistan', 'Kyrgyzstan', 'Tajikistan', 'Afghanistan', 'Georgia', 'Armenia', 'Azerbaijan'],
  iran: ['Iran'],
  east_asia: ['China', 'Japan', 'South Korea', 'North Korea', 'Mongolia', 'Taiwan'],
  india: ['India', 'Bangladesh', 'Nepal', 'Bhutan', 'Sri Lanka'],
  pakistan: ['Pakistan'],
  southeast_asia: ['Indonesia', 'Malaysia', 'Philippines', 'Brunei', 'East Timor', 'Myanmar', 'Thailand', 'Laos', 'Cambodia', 'Vietnam', 'Papua New Guinea'],
  australia: ['Australia', 'New Zealand', 'Solomon Islands', 'New Caledonia', 'Vanuatu', 'Fiji']
}

/** Reverse lookup: country name -> territory id. */
export const COUNTRY_TO_TERRITORY: Record<string, string> = {}
for (const [tId, countries] of Object.entries(TERRITORY_COUNTRIES)) {
  for (const country of countries) COUNTRY_TO_TERRITORY[country] = tId
}

export type CountryGeoJSON = GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, { name: string }>

/** Replace the single United States and Russia features with the parts the table above names. */
export function splitCountries(geojson: CountryGeoJSON): void {
  const replace = (name: string, split: (g: GeoJSON.Polygon | GeoJSON.MultiPolygon) => Record<string, number[][][][]>) => {
    const i = geojson.features.findIndex(f => f.properties.name === name)
    if (i < 0) return
    const parts = Object.entries(split(geojson.features[i].geometry)).map(([part, coordinates]) => ({
      type: 'Feature' as const,
      properties: { name: part },
      geometry: { type: 'MultiPolygon' as const, coordinates }
    }))
    geojson.features.splice(i, 1, ...parts)
  }
  replace('United States of America', g => {
    const { alaska, western, eastern } = splitUnitedStates(g)
    return { 'United States (Alaska)': alaska, 'United States (West)': western, 'United States (East)': eastern }
  })
  replace('Russia', g => {
    const { western, siberia } = splitRussia(g)
    return { 'Russia (West)': western, 'Russia (Siberia)': siberia }
  })
}
