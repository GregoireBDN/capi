import { z } from 'zod'
import { isCalendarDate } from '#/common/calendar'
import {
  decimalFromJsonNumber,
  JSON_NUMBER_MARK,
  quoteJsonNumbers,
} from '#/common/decimal'
import {
  type ClosingPrice,
  SecurityPriceError,
  type SecurityPriceProvider,
} from './security-price-provider'

const EODHD_API_URL = 'https://eodhd.com/api/'
const TIMEOUT_MS = 10_000
const MAX_BODY_LENGTH = 1_000_000
/** The free plan's calls in a day; a search counts as one. */
const FREE_PLAN_DAILY_CALLS = 20
/** Listings asked for: one ISIN is often quoted on many exchanges. */
const MAX_LISTINGS = 50
/** EODHD's exchange codes tried first: Paris, then Amsterdam, Brussels, Xetra. */
const PREFERRED_EXCHANGES = ['PA', 'AS', 'BR', 'XETRA']

const listingsSchema = z.array(
  z.looseObject({
    Exchange: z.string(),
    Currency: z.string().nullish(),
    ISIN: z.string().nullish(),
    previousClose: z.string().startsWith(JSON_NUMBER_MARK).nullish(),
    previousCloseDate: z.string().nullish(),
  }),
)
type Listing = z.infer<typeof listingsSchema>[number]

interface EodhdOptions {
  key: string
  timeoutMs?: number
  /** Injected in tests; the global `fetch` otherwise. */
  fetch?: typeof fetch
}

/**
 * EODHD's search API (ADR 0016): one call on an ISIN gives its listings,
 * each with its last closing price, day and currency. The key travels in a
 * header, never in the address, and no error ever carries it.
 */
export class EodhdPriceProvider implements SecurityPriceProvider {
  readonly dailyCalls = FREE_PLAN_DAILY_CALLS
  private readonly fetchFn: typeof fetch

  constructor(private readonly options: EodhdOptions) {
    this.fetchFn = options.fetch ?? fetch
  }

  async latestClose(isin: string): Promise<ClosingPrice | null> {
    const parsed = listingsSchema.safeParse(await this.search(isin))
    if (!parsed.success) throw new SecurityPriceError('malformed')
    const quotes = parsed.data
      .filter((listing) => listing.ISIN === isin && listing.Currency === 'EUR')
      .sort((a, b) => exchangeRank(a) - exchangeRank(b))
      .flatMap((listing) => closeOf(listing) ?? [])
    return quotes[0] ?? null
  }

  private async search(isin: string): Promise<unknown> {
    const url = new URL(`search/${encodeURIComponent(isin)}`, EODHD_API_URL)
    url.searchParams.set('fmt', 'json')
    url.searchParams.set('limit', String(MAX_LISTINGS))
    const text = await this.getText(url)
    if (text.length > MAX_BODY_LENGTH) throw new SecurityPriceError('malformed')
    try {
      return JSON.parse(quoteJsonNumbers(text)) as unknown
    } catch {
      throw new SecurityPriceError('malformed')
    }
  }

  private async getText(url: URL): Promise<string> {
    try {
      const response = await this.fetchFn(url, {
        headers: {
          accept: 'application/json',
          authorization: `Bearer ${this.options.key}`,
        },
        redirect: 'error',
        signal: AbortSignal.timeout(this.options.timeoutMs ?? TIMEOUT_MS),
      })
      if (!response.ok) throw new SecurityPriceError(httpFailure(response))
      return await response.text()
    } catch (error) {
      if (error instanceof SecurityPriceError) throw error
      const name = (error as { name?: string } | null)?.name
      throw new SecurityPriceError(
        name === 'TimeoutError' || name === 'AbortError'
          ? 'timeout'
          : 'network',
      )
    }
  }
}

function httpFailure({ status }: Response) {
  // 402: the day's calls are spent; 429: too many in a minute.
  if (status === 402 || status === 429) return 'limit_reached'
  return status === 401 || status === 403 ? 'key_refused' : 'http'
}

function exchangeRank({ Exchange }: Listing): number {
  const rank = PREFERRED_EXCHANGES.indexOf(Exchange)
  return rank === -1 ? PREFERRED_EXCHANGES.length : rank
}

/** A listing's last close, null without a price above zero or a day. */
function closeOf(listing: Listing): ClosingPrice | null {
  const { previousClose, previousCloseDate: day } = listing
  if (!previousClose || !day || !isCalendarDate(day)) return null
  const priceEur = decimalFromJsonNumber(
    previousClose.slice(JSON_NUMBER_MARK.length),
  )
  return priceEur === null || priceEur === '0' ? null : { day, priceEur }
}
