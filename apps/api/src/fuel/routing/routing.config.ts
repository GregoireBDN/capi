import { z } from 'zod'
import { DEFAULT_ROUTING_API_URL } from './geoplateforme'

/**
 * Road distance of a trip (#1125): IGN's Géoplateforme (public, key-less),
 * asked by the server only with the typed address text and two points.
 * Read from the environment at boot, beside `config/env.ts` (which may only
 * shrink, #970): anything but the literal "false" keeps it enabled.
 */
const routingEnvSchema = z.object({
  ROUTING_API_ENABLED: z
    .string()
    .optional()
    .transform((value) => value !== 'false'),
  ROUTING_API_URL: z.url().default(DEFAULT_ROUTING_API_URL),
})

export type RoutingConfig = z.infer<typeof routingEnvSchema>

/** The routing settings of `source` (the process environment by default). */
export function routingConfig(
  source: Record<string, string | undefined> = process.env,
): RoutingConfig {
  return routingEnvSchema.parse(source)
}
