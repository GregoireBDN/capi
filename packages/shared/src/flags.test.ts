import { describe, expect, it } from 'vitest'
import { FLAG_NAMES, flagIcon, flagOf, flagSections } from './flags'

const found = (query: string) =>
  flagSections(query).flatMap(({ codes }) => codes)

describe('a flag in place of an envelope’s icon', () => {
  it('reads the flag of an icon’s name', () => {
    expect(flagOf('flag-pt')).toBe('pt')
    expect(flagOf(flagIcon('gb-sct'))).toBe('gb-sct')
  })

  it('is none for an icon, an unknown code or nothing', () => {
    expect(flagOf('plane')).toBeNull()
    expect(flagOf('flag-xx')).toBeNull()
    expect(flagOf('flag-toString')).toBeNull()
    expect(flagOf(null)).toBeNull()
  })

  it('fits what the API accepts for an envelope’s icon', () => {
    for (const code of Object.keys(FLAG_NAMES) as (keyof typeof FLAG_NAMES)[])
      expect(flagIcon(code)).toMatch(/^[a-z0-9-]{1,40}$/)
  })

  it('shows the usual countries first, then all of them', () => {
    const [usual, all] = flagSections('')
    expect(usual.codes).toContain('pt')
    expect(all.codes).toHaveLength(Object.keys(FLAG_NAMES).length)
  })

  it('finds a country without its accents or hyphens', () => {
    expect(found('etats unis')).toEqual(['us'])
    expect(found("cote d'ivoire")).toEqual(['ci'])
    expect(found('GRÈCE')).toEqual(['gr'])
  })

  it('puts the names that start with the search first', () => {
    expect(found('ma').indexOf('ma')).toBeLessThan(found('ma').indexOf('dk'))
    expect(found('guinée')[0]).toBe('gn')
    expect(found('zzz')).toEqual([])
    expect(found('!')).toEqual([])
  })
})
