/**
 * Static demo build (`npm run build:demo`, VITE_STATIC_DEMO=1): the game UI with no server,
 * published at wargames.noblerworks.com/play/. Every GET to /api/* is answered from JSON files
 * captured from a READ_ONLY server (`scripts/build-demo.ts`), so the shapes are the server's own;
 * every other request is refused. Off in normal builds, where the UI talks to the local server.
 */

export const STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === '1'

const BASE = import.meta.env.BASE_URL

/** The captured file that stands in for an /api path: /api/games/<id> -> api/games/<id>.json. */
export function staticApiPath(pathname: string): string | null {
  if (!pathname.startsWith('/api/')) return null
  const rest = pathname.slice('/api/'.length).replace(/\/+$/, '')
  if (!/^[A-Za-z0-9_/-]+$/.test(rest) || rest.split('/').includes('..')) return null
  return `${BASE}api/${rest}.json`
}

/** Where a link to the server's recap page points; in the demo, the captured HTML file. */
export function recapHref(id: string | null): string {
  if (!STATIC_DEMO) return id ? `/api/recap?id=${encodeURIComponent(id)}&download` : '/api/recap?download'
  return `${BASE}api/recap/${encodeURIComponent(id ?? 'current')}.html`
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

/** Route the UI's /api calls to the captured files. Call once, before the UI starts. */
export function installStaticApi(): void {
  const realFetch = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.href)
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return realFetch(input, init)
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    if (method !== 'GET') return jsonResponse({ error: 'This is a recorded demo: nothing can be changed.' }, 403)
    const file = staticApiPath(url.pathname)
    if (!file) return jsonResponse({ error: 'Not in the demo' }, 404)
    return realFetch(file)
  }
}
