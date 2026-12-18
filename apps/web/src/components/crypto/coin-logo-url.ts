import { COIN_LOGOS } from './coin-logos.gen'

/**
 * The coin's own logo (#1204), served by the app itself from
 * `public/coins/` (`scripts/coin-logos.mjs`), undefined for a ticker the set
 * has no logo for: that one keeps its ticker disc.
 */
export function coinLogoUrl(symbol: string): string | undefined {
  const ticker = symbol.trim().toUpperCase()
  return COIN_LOGOS.has(ticker)
    ? `/coins/${ticker.toLowerCase()}.svg`
    : undefined
}
