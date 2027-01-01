import { describe, expect, it } from 'vitest'
import { guidePath, guidePlaces, isRinged } from './bank-guides'
import type { BankGuide, GuideStep } from './bank-guides'
import {
  ADDRESS_FAMILY_WORDS,
  addressGuide,
  CRYPTO_PLACE_LOGOS,
  CRYPTO_PLACES,
  cryptoPlaceNamed,
  cryptoPlaceWords,
  otherPlace,
  searchCryptoPlaces,
  typedPlace,
} from './crypto-places'
import type { CryptoPlaceKind } from './crypto-places'
import { CRYPTO_EXCHANGE_PROVIDER_LABELS } from './crypto-sources'

const names = (typed: string, kind: CryptoPlaceKind = 'platform') =>
  searchCryptoPlaces(typed, kind).map((p) => p.name)

/** The same rules as a bank's guide (`bank-guides.test.ts`). */
function checkGuide(guide: BankGuide) {
  expect(guide.initials).toMatch(/^\p{Lu}{1,2}$/u)
  expect(guide.accent).toMatch(/^#[0-9a-f]{6}$/)
  const [, host] = /^https:\/\/([^/]+)\/$/.exec(guide.site.url) ?? []
  expect(host).toContain(guide.site.name)
  if (guide.appStore) {
    expect(guide.appStore).toMatch(
      /^https:\/\/apps\.apple\.com\/fr\/app\/id\d+$/,
    )
    expect(guidePlaces(guide)).toContain('app')
  }
  for (const path of guide.paths) {
    if (!('url' in path.source)) throw new Error('no page')
    const [, page] = /^https:\/\/([^/]+)\/.+/.exec(path.source.url) ?? []
    expect(page).toContain(path.source.site)
    expect(path.steps.length).toBeLessThanOrEqual(5)
    for (const step of path.steps) {
      expect(ringsOne(step)).toBe(true)
      expect(step.hint?.length ?? 0).toBeLessThanOrEqual(64)
      if (path.place === 'site') expect(step.nav.length).toBeGreaterThan(0)
    }
  }
}

/** One piece that is drawn, never a grey line. */
function ringsOne({ ring, nav, body }: GuideStep): boolean {
  if (ring.at === 'nav') return nav.at(ring.index) !== undefined
  if (ring.at !== 'body') return false
  const ringed = body.filter((_, index) => isRinged(ring, index, ring.item))
  const [piece] = ringed
  if (ringed.length !== 1 || piece.kind === 'line') return false
  return (
    ring.item === undefined ||
    ('items' in piece && piece.items.at(ring.item) !== undefined)
  )
}

describe('the places coins may be in', () => {
  it('has each once, those Capi reads the file of first', () => {
    const ids = CRYPTO_PLACES.map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
    const read = CRYPTO_PLACES.filter(({ provider }) => provider)
    expect(CRYPTO_PLACES.slice(0, read.length)).toEqual(read)
  })

  it('reads the export of every platform the API knows', () => {
    const { other: _other, ...labels } = CRYPTO_EXCHANGE_PROVIDER_LABELS
    for (const [provider, name] of Object.entries(labels)) {
      const place = CRYPTO_PLACES.find((one) => one.provider === provider)
      expect(place?.name).toBe(name)
      expect(place?.guide).toBeDefined()
    }
  })

  it('has a logo or initials, and a colour', () => {
    for (const { initials, color, logo } of CRYPTO_PLACES) {
      expect(initials).toMatch(/^\p{Lu}{1,2}$/u)
      expect(color).toMatch(/^#[0-9a-f]{6}$/)
      if (logo) expect(CRYPTO_PLACE_LOGOS).toContain(logo)
    }
    const used = CRYPTO_PLACES.flatMap(({ logo }) => logo ?? [])
    expect([...used].sort()).toEqual([...CRYPTO_PLACE_LOGOS])
  })

  it('follows every wallet by an address Capi reads', () => {
    for (const { kind, reads } of CRYPTO_PLACES)
      expect(reads !== undefined && reads.length > 0).toBe(kind === 'wallet')
    expect(ADDRESS_FAMILY_WORDS.evm.name).toBe('Ethereum')
  })

  it('draws steps to real pages, one place to press each', () => {
    for (const place of CRYPTO_PLACES) {
      if (place.guide) checkGuide(place.guide)
      for (const family of place.reads ?? []) {
        const guide = addressGuide(place, family)
        if (guide) checkGuide(guide)
      }
    }
  })
})

describe('searchCryptoPlaces', () => {
  it('finds by a part of the name or another word, accents aside', () => {
    expect(names('bin')).toEqual(['Binance'])
    expect(names('crypto com')).toEqual(['Crypto.com'])
    expect(names('ledger live')).toEqual(['Ledger'])
    expect(names('méta')).toEqual(['MetaMask'])
    expect(names('nowhere')).toEqual([])
  })

  it('lists one kind, and finds the other’s after it (#1954)', () => {
    expect([...names('  '), ...names('', 'wallet')]).toEqual(
      CRYPTO_PLACES.map(({ name }) => name),
    )
    expect(names('bit').at(-1)).toBe('BitBox')
    expect(names('bit', 'wallet')[0]).toBe('BitBox')
  })

  it('says under each where its statement is, or what is read', () => {
    const words = (name: string) => cryptoPlaceWords(cryptoPlaceNamed(name)!)
    expect(words('Kraken')).toBe('Sur le site')
    expect(words('Bitvavo')).toBe('À la main')
    expect(words('Ledger')).toBe('Bitcoin, Ethereum')
    expect(words('MetaMask')).toBe('Ethereum')
  })
})

describe('a place by its name', () => {
  it('is found from an account, whatever the case', () => {
    expect(cryptoPlaceNamed('trade republic')?.id).toBe('trade-republic')
    expect(cryptoPlaceNamed('Ledger Nano')).toBeNull()
    expect(cryptoPlaceNamed(null)).toBeNull()
  })

  it('is made when the list has none: coins typed, or an address', () => {
    const paymium = typedPlace(' Paymium ', 'platform')
    expect(paymium).toMatchObject({ name: 'Paymium', initials: 'P' })
    expect(paymium.provider ?? paymium.reads).toBeUndefined()
    expect(typedPlace('Keystone', 'wallet')).toMatchObject({
      kind: 'wallet',
      reads: ['bitcoin', 'evm'],
    })
    expect(otherPlace('platform')).toBeNull()
    expect(otherPlace('wallet')?.reads).toHaveLength(2)
  })
})

describe('addressGuide', () => {
  it('leads to the xpub for Bitcoin, to the address for Ethereum', () => {
    const ledger = cryptoPlaceNamed('Ledger')!
    const bitcoin = addressGuide(ledger, 'bitcoin')!
    expect(guidePath(bitcoin, 'app').steps.at(-1)?.quote).toBe('xpub…')
    expect(
      addressGuide(ledger, 'evm')!.paths.flatMap(({ steps }) => steps),
    ).toHaveLength(2)
  })

  it('is null where none is drawn', () => {
    expect(addressGuide(cryptoPlaceNamed('Exodus')!, 'evm')).toBeNull()
    expect(addressGuide(cryptoPlaceNamed('MetaMask')!, 'bitcoin')).toBeNull()
  })
})
