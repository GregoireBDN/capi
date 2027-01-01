import { z } from 'zod'
import { EodhdPriceProvider } from './eodhd.provider'
import type { SecurityPriceSource } from './security-price-provider'

/**
 * The source of securities' prices (ADR 0016), read from the environment at
 * boot, beside `config/env.ts` (which may only shrink, #970). None by
 * default: nothing is called and prices are typed or come with statements.
 */
const optional = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().optional(),
)
const securityPriceEnv = z.object({
  /** EODHD's API token. */
  SECURITY_PRICE_API_KEY: optional,
  /** The one Capi account it serves: the free plan is for one person. */
  SECURITY_PRICE_USER_EMAIL: optional,
})

export function securityPriceSourceFrom(
  source: Record<string, string | undefined> = process.env,
): SecurityPriceSource | null {
  const { SECURITY_PRICE_API_KEY: key, SECURITY_PRICE_USER_EMAIL: onlyFor } =
    securityPriceEnv.parse(source)
  if (!key && !onlyFor) return null
  if (!key || !onlyFor) {
    throw new Error(
      'Invalid environment configuration:\n  - SECURITY_PRICE_API_KEY / SECURITY_PRICE_USER_EMAIL: set both or none',
    )
  }
  return { provider: new EodhdPriceProvider({ key }), onlyFor }
}
