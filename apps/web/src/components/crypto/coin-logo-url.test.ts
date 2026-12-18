import { describe, expect, it } from 'vitest'
import { coinLogoUrl } from './coin-logo-url'

describe('coinLogoUrl', () => {
  it('serves a known coin from the app itself', () => {
    expect(coinLogoUrl('BTC')).toBe('/coins/btc.svg')
    expect(coinLogoUrl(' eth ')).toBe('/coins/eth.svg')
  })

  it('has none for an unknown token or the euros waiting', () => {
    expect(coinLogoUrl('ZZZQ')).toBeUndefined()
    expect(coinLogoUrl('EUR')).toBeUndefined()
  })
})
