import { describe, expect, it } from 'vitest'
import { brandForName, brandLogoUrl, searchBrands } from './brand-match'

const slug = (name: string) => brandForName(name)?.slug

describe('brandForName', () => {
  it('matches a name equal to a brand, whatever the case', () => {
    expect(slug('Netflix')).toBe('netflix')
    expect(slug('netflix')).toBe('netflix')
    expect(slug('SPOTIFY')).toBe('spotify')
  })

  it('matches a brand among other words', () => {
    expect(slug('Netflix Premium')).toBe('netflix')
    expect(slug('Abonnement Deezer famille')).toBe('deezer')
  })

  it('ignores spaces, accents and « + »', () => {
    expect(slug('Apple TV+')).toBe('appletv')
    expect(slug('AppleTV')).toBe('appletv')
    expect(slug('Paramount+')).toBe('paramountplus')
    expect(slug('Paramount Plus')).toBe('paramountplus')
    expect(slug("L'Équipe")).toBe('lequipe')
    expect(slug('L EQUIPE')).toBe('lequipe')
  })

  it('matches the other names of a brand', () => {
    expect(slug('PS Plus')).toBe('playstation')
    expect(slug('iCloud+ 200 Go')).toBe('icloud')
  })

  it('prefers the brand paid for over the payment carrier', () => {
    expect(slug('PAYPAL *SPOTIFY')).toBe('spotify')
    expect(slug('PayPal *Netflix.com')).toBe('netflix')
    expect(slug('APPLE.COM/BILL')).toBe('apple')
    expect(slug('PayPal')).toBe('paypal')
  })

  it('prefers the longest brand', () => {
    expect(slug('Apple Music')).toBe('applemusic')
    expect(slug('YouTube Music')).toBe('youtubemusic')
  })

  it('never matches a brand inside another word', () => {
    expect(slug('Freebox Fresh')).toBeUndefined()
    expect(slug('Orangina')).toBeUndefined()
    expect(slug('Netflixette')).toBeUndefined()
  })

  it('never matches a name of fewer than three letters', () => {
    expect(slug('EA')).toBeUndefined()
    expect(slug('ea')).toBeUndefined()
  })

  it('leaves brands the set lacks to the monogram', () => {
    expect(slug('Basic-Fit')).toBeUndefined()
    expect(slug('Canal+')).toBeUndefined()
    expect(slug('EDF')).toBeUndefined()
    expect(slug('')).toBeUndefined()
  })
})

describe('searchBrands', () => {
  it('lists the names starting with the search first', () => {
    const found = searchBrands('apple').map((b) => b.slug)
    expect(found.slice(0, 4)).toEqual([
      'apple',
      'applearcade',
      'applemusic',
      'appletv',
    ])
  })

  it('finds a word inside a name', () => {
    expect(searchBrands('music').map((b) => b.slug)).toContain('applemusic')
  })

  it('lists every brand for an empty search', () => {
    expect(searchBrands(' ').length).toBeGreaterThan(100)
  })
})

it('serves a logo from the app itself', () => {
  expect(brandLogoUrl(brandForName('Netflix')!)).toBe('/brands/netflix.svg')
})
