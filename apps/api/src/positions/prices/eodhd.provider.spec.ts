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
})
