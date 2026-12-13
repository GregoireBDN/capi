import { describe, expect, it, vi } from 'vitest'
import { GeoplateformeProvider, RoutingError } from './geoplateforme'
import { routingConfig } from './routing.config'
import { RoutingService } from './routing.service'

// Synthetic addresses and points only.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

function provider(answer: () => Response | Promise<Response>) {
  const fetch = vi.fn(async (_url: URL) => answer())
  return {
    fetch,
    client: new GeoplateformeProvider({
      baseUrl: 'https://geo.test',
      fetch: fetch as unknown as typeof globalThis.fetch,
    }),
  }
}

const A = { lon: 2.35, lat: 48.85 }
const B = { lon: 2.29, lat: 48.86 }

describe('GeoplateformeProvider', () => {
  it('asks the address index with the typed text only', async () => {
    const { fetch, client } = provider(() =>
      json({
        type: 'FeatureCollection',
        features: [
          {
            geometry: { type: 'Point', coordinates: [2.35, 48.85] },
            properties: { label: '1 Rue Exemple 75000 Ville', score: 0.9 },
          },
          {
            geometry: { type: 'Point', coordinates: [999, 48.85] },
            properties: { label: 'Hors du monde' },
          },
        ],
      }),
    )
    expect(await client.places('1 rue exemple')).toEqual([
      { label: '1 Rue Exemple 75000 Ville', lon: 2.35, lat: 48.85 },
    ])
    const url = new URL(String(fetch.mock.calls[0][0]))
    expect(url.origin + url.pathname).toBe('https://geo.test/geocodage/search')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: '1 rue exemple',
      index: 'address',
      autocomplete: '1',
      limit: '5',
    })
  })

  it('reads the road distance in whole km, at least 1', async () => {
    const { fetch, client } = provider(() =>
      json({ distance: 12_499.6, distanceUnit: 'meter', duration: 900 }),
    )
    expect(await client.roadKm(A, B)).toBe(12)
    const url = new URL(String(fetch.mock.calls[0][0]))
    expect(url.pathname).toBe('/navigation/itineraire')
    expect(url.searchParams.get('start')).toBe('2.35,48.85')
    expect(url.searchParams.get('end')).toBe('2.29,48.86')
    expect(url.searchParams.get('profile')).toBe('car')
    expect(url.searchParams.get('distanceUnit')).toBe('meter')
    const near = provider(() => json({ distance: 120 }))
    expect(await near.client.roadKm(A, A)).toBe(1)
  })

  it('tells a missing road from a service down', async () => {
    await expect(
      provider(() => json({ error: 'no route' }, 400)).client.roadKm(A, B),
    ).rejects.toMatchObject({ kind: 'no_route' })
    await expect(
      provider(() => json({}, 503)).client.roadKm(A, B),
    ).rejects.toMatchObject({ kind: 'unavailable' })
    await expect(
      provider(() => json({}, 429)).client.roadKm(A, B),
    ).rejects.toMatchObject({ kind: 'unavailable' })
    await expect(
      provider(() => {
        throw new TypeError('fetch failed')
      }).client.places('rue'),
    ).rejects.toBeInstanceOf(RoutingError)
    await expect(
      provider(() => new Response('<html>')).client.places('rue'),
    ).rejects.toMatchObject({ kind: 'malformed' })
    await expect(
      provider(() => json({ distance: -3 })).client.roadKm(A, B),
    ).rejects.toMatchObject({ kind: 'malformed' })
  })
})

describe('RoutingService', () => {
  it('never fails: no suggestion and no km when IGN is down', async () => {
    const down = new RoutingService({
      places: () => Promise.reject(new RoutingError('unavailable')),
      roadKm: () => Promise.reject(new RoutingError('unavailable')),
    })
    expect(await down.places('rue')).toEqual({ places: [], available: false })
    expect(await down.roadKm(A, B)).toEqual({
      km: null,
      failure: 'unavailable',
    })
  })

  it('says when no road joins the two points', async () => {
    const noRoad = new RoutingService({
      places: () => Promise.resolve([]),
      roadKm: () => Promise.reject(new RoutingError('no_route')),
    })
    expect(await noRoad.roadKm(A, B)).toEqual({ km: null, failure: 'no_route' })
  })

  it('sends nothing when switched off', async () => {
    const off = new RoutingService(null)
    expect(await off.places('rue')).toEqual({ places: [], available: false })
    expect(await off.roadKm(A, B)).toEqual({ km: null, failure: 'unavailable' })
  })

  it('passes the km through', async () => {
    const on = new RoutingService({
      places: () => Promise.resolve([]),
      roadKm: () => Promise.resolve(42),
    })
    expect(await on.roadKm(A, B)).toEqual({ km: 42 })
  })
})

describe('routingConfig', () => {
  it('is on with IGN by default, off only on "false"', () => {
    expect(routingConfig({})).toEqual({
      ROUTING_API_ENABLED: true,
      ROUTING_API_URL: 'https://data.geopf.fr',
    })
    expect(
      routingConfig({ ROUTING_API_ENABLED: 'false' }).ROUTING_API_ENABLED,
    ).toBe(false)
    expect(() => routingConfig({ ROUTING_API_URL: 'nope' })).toThrow()
  })
})
