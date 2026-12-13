import { z } from 'zod'

/**
 * IGN's Géoplateforme (#1125), the French public geocoder and router,
 * key-less: address suggestions (`geocodage/search`, the Base Adresse
 * Nationale) and the road distance between two points
 * (`navigation/itineraire`). Asked by the server only, with the typed text
 * or the two points and nothing else (no user, no cookie). Never logs an
 * address, a point or a distance.
 */

export const DEFAULT_ROUTING_API_URL = 'https://data.geopf.fr'
/** Requests are abandoned after this long. */
export const ROUTING_API_TIMEOUT_MS = 6_000
const MAX_BODY_LENGTH = 2_000_000
/** Suggestions asked for one text. */
export const PLACES_LIMIT = 5

export type RoutingFailure = 'unavailable' | 'malformed' | 'no_route'

export class RoutingError extends Error {
  constructor(readonly kind: RoutingFailure) {
    super(`Géoplateforme ${kind}`)
  }
}

/** A point, WGS 84 degrees. */
export interface Point {
  lon: number
  lat: number
}

/** An address suggestion. */
export interface Place extends Point {
  label: string
}

const placesSchema = z.looseObject({
  features: z.array(
    z.looseObject({
      geometry: z.looseObject({
        coordinates: z.tuple([z.number(), z.number()]).rest(z.number()),
      }),
      properties: z.looseObject({ label: z.string().min(1) }),
    }),
  ),
})

const routeSchema = z.looseObject({ distance: z.number().nonnegative() })

interface Options {
  baseUrl?: string
  timeoutMs?: number
  /** Injected in tests; the global `fetch` otherwise. */
  fetch?: typeof fetch
}

/** What the trip sheet asks of the Géoplateforme. */
export interface RoutingProvider {
  places(text: string): Promise<Place[]>
  /** The road distance by car, fastest route, in whole km (at least 1). */
  roadKm(from: Point, to: Point): Promise<number>
}

export class GeoplateformeProvider implements RoutingProvider {
  private readonly baseUrl: string
  private readonly timeoutMs: number
  private readonly fetchFn: typeof fetch

  constructor(options: Options = {}) {
    const base = options.baseUrl ?? DEFAULT_ROUTING_API_URL
    this.baseUrl = base.endsWith('/') ? base : `${base}/`
    this.timeoutMs = options.timeoutMs ?? ROUTING_API_TIMEOUT_MS
    this.fetchFn = options.fetch ?? fetch
  }

  async places(text: string): Promise<Place[]> {
    const body = await this.getJson('geocodage/search', {
      q: text,
      index: 'address',
      autocomplete: '1',
      limit: String(PLACES_LIMIT),
    })
    const parsed = placesSchema.safeParse(body)
    if (!parsed.success) throw new RoutingError('malformed')
    return parsed.data.features
      .map(({ geometry, properties }) => ({
        label: properties.label.slice(0, 200),
        lon: geometry.coordinates[0],
        lat: geometry.coordinates[1],
      }))
      .filter((place) => isPoint(place))
      .slice(0, PLACES_LIMIT)
  }

  async roadKm(from: Point, to: Point): Promise<number> {
    const body = await this.getJson('navigation/itineraire', {
      resource: 'bdtopo-osrm',
      profile: 'car',
      optimization: 'fastest',
      start: `${from.lon},${from.lat}`,
      end: `${to.lon},${to.lat}`,
      distanceUnit: 'meter',
      getSteps: 'false',
      getBbox: 'false',
    })
    const parsed = routeSchema.safeParse(body)
    if (!parsed.success) throw new RoutingError('malformed')
    return Math.max(1, Math.round(parsed.data.distance / 1000))
  }

  private async getJson(
    path: string,
    params: Record<string, string>,
  ): Promise<unknown> {
    const url = new URL(path, this.baseUrl)
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value)
    }
    let response: Response
    try {
      response = await this.fetchFn(url, {
        headers: { accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(this.timeoutMs),
      })
    } catch {
      throw new RoutingError('unavailable')
    }
    // The router answers 4xx when no road joins the two points.
    if (
      response.status >= 400 &&
      response.status < 500 &&
      path.startsWith('navigation')
    ) {
      throw new RoutingError(
        response.status === 429 ? 'unavailable' : 'no_route',
      )
    }
    if (!response.ok) throw new RoutingError('unavailable')
    const text = await response.text().catch(() => {
      throw new RoutingError('unavailable')
    })
    if (text.length > MAX_BODY_LENGTH) throw new RoutingError('malformed')
    try {
      return JSON.parse(text) as unknown
    } catch {
      throw new RoutingError('malformed')
    }
  }
}

/** A point on Earth. */
export function isPoint({ lon, lat }: Point): boolean {
  return (
    Number.isFinite(lon) &&
    Number.isFinite(lat) &&
    Math.abs(lon) <= 180 &&
    Math.abs(lat) <= 90
  )
}
