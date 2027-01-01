import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { titleLetter, titleLogo } from './title-logos'
import { TITLE_MARKS } from './title-marks.gen'

const here = (path: string) =>
  existsSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)))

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

  it('has its file on the web and in the app', () => {
    const isins = [
      ...Object.keys(TITLE_MARKS),
      ...['FR0000120073', 'FR0000121014', 'US5949181045', 'FR0000045072'],
    ]
    const missing = isins
      .map((isin) => titleLogo({ isin, name: '' })!)
      .flatMap(({ from, slug }) =>
        from === 'mark'
          ? [`apps/web/public/titles/${slug}.svg`]
          : [
              `apps/web/public/${from === 'bank' ? 'banks' : 'titles'}/${slug}.png`,
              `apps/mobile/assets/${from === 'bank' ? 'banks' : 'titles'}/${slug}.png`,
            ],
      )
      .filter((file) => !here(file))
    expect(missing).toEqual([])
  })
})
