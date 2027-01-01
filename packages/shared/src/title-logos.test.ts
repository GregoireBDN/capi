import { describe, expect, it } from 'vitest'
import { titleLetter, titleLogo } from './title-logos'

describe('the logo of a title (#1955)', () => {
  it.each([
    ['a mark that is drawn', 'NL0000235190', 'mark', 'airbus'],
    ['a picture kept by hand', 'FR0000121014', 'picture', 'lvmh'],
    ['a bank', 'FR0000131104', 'bank', 'bnp'],
  ])('is its company’s: %s', (_how, isin, from, slug) => {
    // Whatever the user calls it.
    expect(titleLogo({ isin, name: 'Mes titres' })).toEqual({ from, slug })
  })

  it('is the one of the house that makes a fund', () => {
    const easy = { isin: 'ZZ00MSCIWD03', name: 'BNP Paribas Easy fictif' }
    expect(titleLogo(easy)).toEqual({ from: 'bank', slug: 'bnp' })
  })

  it('is never guessed from a name', () => {
    expect(titleLogo({ isin: 'ZZ00MSCIWD03', name: 'Airbus' })).toBeNull()
  })

  it('leaves a letter, past the word « ETF »', () => {
    expect(titleLetter('ETF Monde (test)')).toBe('M')
    expect(titleLetter('émergents')).toBe('É')
    expect(titleLetter('')).toBe('?')
  })
})
