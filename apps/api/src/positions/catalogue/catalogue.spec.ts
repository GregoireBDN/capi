import { describe, expect, it } from 'vitest'
import { isValidIsin } from '../isin'
import { CATALOGUE } from './catalogue.gen'
import { commonSecurities, searchCatalogue, withTicker } from './catalogue'
import { COMMON } from './common'

const lines = (list: string) => list.trim().split('\n')

describe('the list of securities (#1955)', () => {
  it('holds well-formed lines: a valid ISIN, a ticker or none, a name', () => {
    const wrong = [...lines(COMMON), ...lines(CATALOGUE)].filter((line) => {
      const [isin, , name, ...rest] = line.split('|')
      return !isValidIsin(isin) || !name?.trim() || rest.length > 0
    })
    expect(wrong).toEqual([])
  })

  it('names each security once in the generated part', () => {
    const isins = lines(CATALOGUE).map((line) => line.split('|')[0])
    expect(new Set(isins).size).toBe(isins.length)
  })

  it('offers the common ones in their order', () => {
    expect(commonSecurities().map((security) => security.isin)).toEqual(
      lines(COMMON).map((line) => line.split('|')[0]),
    )
  })

  it.each([
    ['a word of the name', 'monde', 'FR001400U5Q4'],
    ['the start of two words, in any order', 'par bnp', 'FR0000131104'],
    ['a name without its accents and signs', 'loreal', 'FR0000120321'],
    ['a name without its spaces', 'sp500', 'FR0011871128'],
    ['a ticker', 'cw8', 'LU1681043599'],
    ['the start of an ISIN', 'IE0002XZ', 'IE0002XZSHO1'],
  ])('finds one by %s', (_by, typed, isin) => {
    expect(searchCatalogue(typed, 5).map((found) => found.isin)).toContain(isin)
  })

  it('puts the very ticker first, then the common ones', () => {
    expect(searchCatalogue('ai', 20)[0].isin).toBe('FR0000120073')
    expect(searchCatalogue('amundi', 2).map((found) => found.ticker)).toEqual([
      'DCAM',
      'PSP5',
    ])
  })

  it('finds nothing for an unknown name or no text, and keeps to the limit', () => {
    expect(searchCatalogue('zzzz', 5)).toEqual([])
    expect(searchCatalogue('  ', 5)).toEqual([])
    expect(searchCatalogue('a', 3)).toHaveLength(3)
  })

  it('gives a security kept without a ticker the one of the list', () => {
    const kept = { isin: 'FR0000121014', name: 'Mes sacs', ticker: null }
    expect(withTicker(kept)).toEqual({ ...kept, ticker: 'MC' })
    expect(withTicker({ ...kept, ticker: 'ABC' }).ticker).toBe('ABC')
    expect(withTicker({ ...kept, isin: 'ZZ00MSCIWD03' }).ticker).toBeNull()
  })
})
