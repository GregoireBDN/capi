import { z } from 'zod'
import { isCalendarDate } from '#/common/calendar'
import {
  addDecimals,
  decimalFromJsonNumber,
  JSON_NUMBER_MARK,
  quoteJsonNumbers,
} from '#/common/decimal'
import {
  type AnnouncedDividend,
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
    Code: z.string(),
    Exchange: z.string(),
    Currency: z.string().nullish(),
    ISIN: z.string().nullish(),
    /** The listing the company itself is known by. */
    isPrimary: z.boolean().nullish(),
    previousClose: z.string().startsWith(JSON_NUMBER_MARK).nullish(),
    previousCloseDate: z.string().nullish(),
  }),
)
type Listing = z.infer<typeof listingsSchema>[number]

const jsonNumber = z.string().startsWith(JSON_NUMBER_MARK).nullish()
const dividendsSchema = z.array(
  z.looseObject({
    date: z.string(),
    paymentDate: z.string().nullish(),
    /** Divided by the later splits; the other one is what was paid. */
    value: jsonNumber,
    unadjustedValue: jsonNumber,
    currency: z.string().nullish(),
  }),
)
type PaidDividend = z.infer<typeof dividendsSchema>[number]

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
  /** `MC.PA` by ISIN, learnt by every search: a dividend is asked by it. */
  private readonly symbols = new Map<string, string | null>()

  constructor(private readonly options: EodhdOptions) {
    this.fetchFn = options.fetch ?? fetch
  }

  async latestClose(isin: string): Promise<ClosingPrice | null> {
    const quotes = (await this.listings(isin))
      .filter((listing) => listing.ISIN === isin && listing.Currency === 'EUR')
      .sort((a, b) => exchangeRank(a) - exchangeRank(b))
      .flatMap((listing) => closeOf(listing) ?? [])
    return quotes[0] ?? null
  }

  dividendCalls(isin: string): number {
    const symbol = this.symbols.get(isin)
    if (symbol === undefined) return 2
    return symbol === null ? 0 : 1
  }

  async dividends(isin: string, since: string): Promise<AnnouncedDividend[]> {
    if (!this.symbols.has(isin)) await this.listings(isin)
    const symbol = this.symbols.get(isin)
    if (!symbol) return []
    const url = new URL(`div/${encodeURIComponent(symbol)}`, EODHD_API_URL)
    url.searchParams.set('fmt', 'json')
    url.searchParams.set('from', since)
    const parsed = dividendsSchema.safeParse(await this.getJson(url))
    if (!parsed.success) throw new SecurityPriceError('malformed')
    return oneADay(parsed.data.flatMap((paid) => dividendOf(paid) ?? []))
  }

  private async listings(isin: string): Promise<Listing[]> {
    const parsed = listingsSchema.safeParse(await this.search(isin))
    if (!parsed.success) throw new SecurityPriceError('malformed')
    this.symbols.set(isin, symbolOf(parsed.data, isin))
    return parsed.data
  }

  private search(isin: string): Promise<unknown> {
    const url = new URL(`search/${encodeURIComponent(isin)}`, EODHD_API_URL)
    url.searchParams.set('fmt', 'json')
    url.searchParams.set('limit', String(MAX_LISTINGS))
    return this.getJson(url)
  }

  private async getJson(url: URL): Promise<unknown> {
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

/**
 * The listing its dividends are asked by, in any currency: the company's own,
 * else Paris first. A listing without an ISIN (most American ones) was found
 * by this ISIN all the same.
 */
function symbolOf(listings: readonly Listing[], isin: string): string | null {
  const [best] = listings
    .filter((listing) => !listing.ISIN || listing.ISIN === isin)
    .sort(
      (a, b) =>
        Number(b.isPrimary ?? false) - Number(a.isPrimary ?? false) ||
        exchangeRank(a) - exchangeRank(b),
    )
  return best ? `${best.Code}.${best.Exchange}` : null
}

function dividendOf(paid: PaidDividend): AnnouncedDividend | null {
  const literal = paid.unadjustedValue ?? paid.value
  const { date: exDay, paymentDate, currency } = paid
  if (!literal || !isCalendarDate(exDay)) return null
  if (!currency || !/^[A-Z]{3}$/.test(currency)) return null
  const amountPerShare = decimalFromJsonNumber(
    literal.slice(JSON_NUMBER_MARK.length),
  )
  if (amountPerShare === null || amountPerShare === '0') return null
  const said = paymentDate && isCalendarDate(paymentDate) ? paymentDate : exDay
  return {
    exDay,
    paidOn: said < exDay ? exDay : said,
    amountPerShare,
    currency,
  }
}

/** An ordinary and a special dividend of one day are paid as one. */
function oneADay(paid: readonly AnnouncedDividend[]): AnnouncedDividend[] {
  const days = new Map<string, AnnouncedDividend>()
  for (const one of paid) {
    const same = days.get(one.exDay)
    if (!same) days.set(one.exDay, one)
    else if (same.currency === one.currency)
      days.set(one.exDay, {
        ...same,
        amountPerShare: addDecimals(same.amountPerShare, one.amountPerShare),
      })
  }
  return [...days.values()]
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
