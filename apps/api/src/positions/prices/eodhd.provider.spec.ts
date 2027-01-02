import { describe, expect, it } from 'vitest'
import { EodhdPriceProvider } from './eodhd.provider'
import { SecurityPriceError } from './security-price-provider'

/** Mocked HTTP and synthetic ISINs only: never the network, never a real key. */
const ISIN = 'ZZ00MSCIWD03'
const KEY = 'spec-key-never-real'

function provider(
  answer: () => Response | Promise<Response>,
  urls: URL[] = [],
  headers: unknown[] = [],
) {
  return new EodhdPriceProvider({
    key: KEY,
    timeoutMs: 20,
    fetch: ((url: URL, init: RequestInit) => {
      urls.push(url)
      headers.push(init.headers)
      return Promise.resolve().then(answer)
    }) as unknown as typeof fetch,
  })
}

const listing = (over: Record<string, unknown> = {}) => ({
  Code: 'WLD',
  Exchange: 'PA',
  Name: 'ETF Monde fictif',
  Currency: 'EUR',
  ISIN,
  previousClose: 110.5,
  previousCloseDate: '2026-11-04',
  ...over,
})
const json = (body: unknown) => () => new Response(JSON.stringify(body))

describe('EodhdPriceProvider', () => {
  it('sends the ISIN in one call, the key in a header only', async () => {
    const urls: URL[] = []
    const headers: unknown[] = []
    await provider(json([listing()]), urls, headers).latestClose(ISIN)
    expect(urls).toHaveLength(1)
    expect(urls[0].origin + urls[0].pathname).toBe(
      `https://eodhd.com/api/search/${ISIN}`,
    )
    expect(Object.fromEntries(urls[0].searchParams)).toEqual({
      fmt: 'json',
      limit: '50',
    })
    expect(headers).toEqual([
      { accept: 'application/json', authorization: `Bearer ${KEY}` },
    ])
  })

  it('reads the price from its text, without a float', async () => {
    const text = JSON.stringify([listing()]).replace(
      '110.5',
      '110.12345678901234567',
    )
    expect(await provider(() => new Response(text)).latestClose(ISIN)).toEqual({
      day: '2026-11-04',
      priceEur: '110.12345678901234567',
    })
  })

  it('takes Paris first among the euro listings of that ISIN', async () => {
    const close = await provider(
      json([
        listing({ Exchange: 'F', previousClose: 1 }),
        listing({ ISIN: 'ZZ00EMMKT008', previousClose: 2 }),
        listing({ Exchange: 'LSE', Currency: 'USD', previousClose: 3 }),
        listing({ previousClose: 4 }),
      ]),
    ).latestClose(ISIN)
    expect(close?.priceEur).toBe('4')
  })

  it.each([
    ['unknown', []],
    ['another currency only', [listing({ Currency: 'USD' })]],
    ['no price', [listing({ previousClose: null })]],
    ['a price of zero', [listing({ previousClose: 0 })]],
    ['no day', [listing({ previousCloseDate: '0000-00-00' })]],
  ])('has no price: %s', async (_, body) => {
    expect(await provider(json(body)).latestClose(ISIN)).toBeNull()
  })

  it.each([
    ['limit_reached', () => new Response('', { status: 402 })],
    ['limit_reached', () => new Response('', { status: 429 })],
    ['key_refused', () => new Response('', { status: 401 })],
    ['http', () => new Response('', { status: 500 })],
    ['malformed', () => new Response('<html>')],
    ['malformed', json({ error: 'x' })],
    ['network', () => Promise.reject(new TypeError(`fetch ${KEY}`))],
  ])('fails as %s, without the key in the error', async (reason, answer) => {
    const error = await provider(answer)
      .latestClose(ISIN)
      .catch((e: unknown) => e as SecurityPriceError)
    expect(error).toBeInstanceOf(SecurityPriceError)
    expect((error as SecurityPriceError).reason).toBe(reason)
    expect(String((error as Error).stack)).not.toContain(KEY)
    expect((error as Error).cause).toBeUndefined()
  })

  describe('dividends (#1658)', () => {
    const paid = (over: Record<string, unknown> = {}) => ({
      date: '2026-09-10',
      paymentDate: '2026-09-15',
      value: 0.55,
      unadjustedValue: 1.1,
      currency: 'EUR',
      ...over,
    })
    /** The search first, then the dividends. */
    const source = (listings: unknown, body: unknown, urls: URL[] = []) =>
      provider(
        () => json(urls.at(-1)!.pathname.includes('/div/') ? body : listings)(),
        urls,
      )

    it('asks by the company’s own listing, learnt once', async () => {
      const urls: URL[] = []
      const eodhd = source(
        [
          listing(),
          listing({ Code: 'WLD', Exchange: 'US', ISIN: null, isPrimary: true }),
          listing({ Code: 'NO', ISIN: 'ZZ00EMMKT008', isPrimary: true }),
        ],
        [paid()],
        urls,
      )
      expect(eodhd.dividendCalls(ISIN)).toBe(2)
      expect(await eodhd.dividends(ISIN, '2025-11-05')).toEqual([
        {
          exDay: '2026-09-10',
          paidOn: '2026-09-15',
          amountPerShare: '1.1',
          currency: 'EUR',
        },
      ])
      expect(eodhd.dividendCalls(ISIN)).toBe(1)
      await eodhd.dividends(ISIN, '2025-11-05')
      expect(urls.map((url) => url.pathname)).toEqual([
        `/api/search/${ISIN}`,
        '/api/div/WLD.US',
        '/api/div/WLD.US',
      ])
      expect(Object.fromEntries(urls[1].searchParams)).toEqual({
        fmt: 'json',
        from: '2025-11-05',
      })
    })

    it('asks nothing more for a security the source does not know', async () => {
      const urls: URL[] = []
      const eodhd = source([], [], urls)
      expect(await eodhd.dividends(ISIN, '2025-11-05')).toEqual([])
      expect(eodhd.dividendCalls(ISIN)).toBe(0)
      expect(urls).toHaveLength(1)
    })

    it('adds up what one day paid, and dates it on its ex day without better', async () => {
      const eodhd = source(
        [listing()],
        [
          paid({ paymentDate: null }),
          paid({ unadjustedValue: 0.25 }),
          paid({ date: '2026-06-10', paymentDate: '2026-06-01' }),
          paid({ date: '2026-03-10', unadjustedValue: null, value: 0.4 }),
          paid({ date: '2026-02-10', unadjustedValue: 0 }),
          paid({ date: '0000-00-00' }),
          paid({ date: '2026-01-10', currency: null }),
        ],
      )
      expect(
        (await eodhd.dividends(ISIN, '2025-11-05')).map((d) => [
          d.exDay,
          d.paidOn,
          d.amountPerShare,
        ]),
      ).toEqual([
        ['2026-09-10', '2026-09-10', '1.35'],
        ['2026-06-10', '2026-06-10', '1.1'],
        ['2026-03-10', '2026-09-15', '0.4'],
      ])
    })

    it('fails on an answer it cannot read', async () => {
      await expect(
        source([listing()], { error: 'x' }).dividends(ISIN, '2025-11-05'),
      ).rejects.toMatchObject({ reason: 'malformed' })
    })
  })
})
