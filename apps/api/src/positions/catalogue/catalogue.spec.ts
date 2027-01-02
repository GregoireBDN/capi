import { describe, expect, it } from 'vitest'
import { isValidIsin } from '../isin'
import { CATALOGUE } from './catalogue.gen'
import { kindOf, searchCatalogue, withTicker } from './catalogue'
import { COMMON, KNOWN } from './common'

const lines = (list: string) => list.trim().split('\n')

describe('the list of securities (#1955)', () => {
  it('holds well-formed lines: a valid ISIN, a ticker or none, a name', () => {
    const wrong = [COMMON, KNOWN, CATALOGUE].flatMap(lines).filter((line) => {
      const [isin, , name, kind = 'ETF', ...rest] = line.split('|')
      const known = kind === 'ETF' && rest.length === 0
      return !isValidIsin(isin) || !name?.trim() || !known
    })
    expect(wrong).toEqual([])
  })

  it.each([
    ['generated part', [CATALOGUE]],
    ['part kept by hand', [COMMON, KNOWN]],
  ])('names each security once in the %s', (_part, lists) => {
    const isins = lists.flatMap(lines).map((line) => line.split('|')[0])
    expect(new Set(isins).size).toBe(isins.length)
  })

  it('knows by hand only what the register holds too', () => {
    const traded = new Set(lines(CATALOGUE).map((line) => line.split('|')[0]))
    const byHand = [COMMON, KNOWN].flatMap(lines)
    expect(byHand.filter((line) => !traded.has(line.split('|')[0]))).toEqual([])
  })

  it('offers the whole list before a word, the common ones first', () => {
    const offered = searchCatalogue('  ').map((security) => security.isin)
    const known = [COMMON, KNOWN]
      .flatMap(lines)
      .map((line) => line.split('|')[0])
    expect(offered.slice(0, known.length)).toEqual(known)
    expect(new Set(offered).size).toBe(lines(CATALOGUE).length)
    // Then the ones of France, then the others.
    const rest = offered.slice(known.length)
    const abroad = rest.findIndex((isin) => !isin.startsWith('FR'))
    expect(abroad).toBeGreaterThan(500)
    expect(rest.slice(abroad).some((isin) => isin.startsWith('FR'))).toBe(false)
  })

  it.each([
    ['a word of the name', 'monde', 'FR001400U5Q4'],
    ['the start of two words, in any order', 'par bnp', 'FR0000131104'],
    ['a name without its accents and signs', 'loreal', 'FR0000120321'],
    ['a name without its spaces', 'sp500', 'FR0011871128'],
    ['a ticker', 'cw8', 'LU1681043599'],
    ['the start of an ISIN', 'IE0002XZ', 'IE0002XZSHO1'],
    ['the name of a company far from Paris', 'nvidia', 'US67066G1040'],
    ['the name of a small company of Paris', 'poujoulat', 'FR0000066441'],
  ])('finds one by %s', (_by, typed, isin) => {
    const found = searchCatalogue(typed).slice(0, 5)
    expect(found.map((security) => security.isin)).toContain(isin)
  })

  it('puts the very ticker first, then the common ones', () => {
    expect(searchCatalogue('ai')[0].isin).toBe('FR0000120073')
    const amundi = searchCatalogue('amundi').slice(0, 2)
    expect(amundi.map((found) => found.ticker)).toEqual(['DCAM', 'PSP5'])
  })

  it('puts a name that starts so before one that holds the letters', () => {
    expect(searchCatalogue('sap')[0].isin).toBe('DE0007164600')
    expect(searchCatalogue('apple')[0].isin).toBe('US0378331005')
  })

  it('finds nothing for an unknown name', () => {
    expect(searchCatalogue('zzzz')).toEqual([])
  })

  it('tells a share from an ETF, and says nothing of one it has not', () => {
    expect(kindOf('FR0000121014')).toBe('share')
    expect(kindOf('FR001400U5Q4')).toBe('etf')
    expect(kindOf('ZZ00MSCIWD03')).toBeNull()
  })

  it('marks by hand as an ETF what the register calls one', () => {
    const kinds = new Map(
      lines(CATALOGUE).map((line) => [line.split('|')[0], line.split('|')[3]]),
    )
    const wrong = [COMMON, KNOWN]
      .flatMap(lines)
      .map((line) => line.split('|'))
      .filter(([isin, , , kind]) => kinds.get(isin) !== kind)
    expect(wrong).toEqual([])
  })

  it('gives a security kept without a ticker the one of the list', () => {
    const kept = { isin: 'FR0000121014', name: 'Mes sacs', ticker: null }
    expect(withTicker(kept)).toEqual({ ...kept, ticker: 'MC' })
    expect(withTicker({ ...kept, ticker: 'ABC' }).ticker).toBe('ABC')
    expect(withTicker({ ...kept, isin: 'ZZ00MSCIWD03' }).ticker).toBeNull()
  })
})
