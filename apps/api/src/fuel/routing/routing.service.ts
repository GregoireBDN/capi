import { Inject, Injectable, Logger } from '@nestjs/common'
import { type Point, RoutingError, type RoutingProvider } from './geoplateforme'
import type { PlacesDto, RoadKmDto } from './routing.dto'

/** The Géoplateforme client, or null when `ROUTING_API_ENABLED=false`. */
export const ROUTING_PROVIDER = Symbol('ROUTING_PROVIDER')

/**
 * Km of a trip from two addresses (#1125). A failure is never an error:
 * the trip sheet leaves the km to type. Logs the failure's kind only,
 * never an address, a point or a distance; stores nothing.
 */
@Injectable()
export class RoutingService {
  private readonly logger = new Logger(RoutingService.name)

  constructor(
    @Inject(ROUTING_PROVIDER)
    private readonly provider: RoutingProvider | null,
  ) {}

  async places(text: string): Promise<PlacesDto> {
    if (!this.provider) return { places: [], available: false }
    try {
      return { places: await this.provider.places(text), available: true }
    } catch (error) {
      this.failed('places', error)
      return { places: [], available: false }
    }
  }

  async roadKm(from: Point, to: Point): Promise<RoadKmDto> {
    if (!this.provider) return { km: null, failure: 'unavailable' }
    try {
      return { km: await this.provider.roadKm(from, to) }
    } catch (error) {
      this.failed('route', error)
      const noRoute = error instanceof RoutingError && error.kind === 'no_route'
      return { km: null, failure: noRoute ? 'no_route' : 'unavailable' }
    }
  }

  private failed(what: string, error: unknown) {
    const kind = error instanceof RoutingError ? error.kind : 'error'
    this.logger.warn(`Géoplateforme ${what} failed (${kind})`)
  }
}
