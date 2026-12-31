import { describe, expect, it } from 'vitest'
import {
  categoryLine,
  cleanNote,
  closeAnywayWords,
  closeKey,
  monthCloseFailure,
  monthLeft,
} from './month-review'

const category = {
  categoryId: 'c1',
  name: 'Courses',
  kind: 'expense' as const,
  amountCents: 42_000,
  previousAmountCents: 40_000,
  targetCents: 40_000,
}

describe('a category of the month', () => {
  it('is over its target and says how much it rose', () => {
    expect(categoryLine(category)).toMatchObject({
      over: true,
      deltaCents: 2_000,
      good: false,
      deltaWords: 'en hausse de 20\u00a0€',
    })
  })

  it('finds spending that did not go up good news', () => {
    expect(
      categoryLine({ ...category, amountCents: 35_000, targetCents: null }),
    ).toMatchObject({
      over: false,
      good: true,
      deltaWords: 'en baisse de 50\u00a0€',
    })
    expect(
      categoryLine({ ...category, amountCents: 40_000 }).deltaWords,
    ).toBeNull()
  })
})

describe('closing a month', () => {
  it('waits for the month to end', () => {
    expect(closeKey({ month: '2026-11', closable: false }, 0)).toEqual({
      label: 'Mois pas terminé',
      ready: false,
      asks: false,
    })
  })

  it('asks before closing with steps left', () => {
    expect(closeKey({ month: '2026-11', closable: true }, 2)).toEqual({
      label: 'Clôturer',
      ready: false,
      asks: true,
    })
    expect(closeAnywayWords(2).title).not.toBe('')
  })

  it('names the month once everything is in order', () => {
    const key = closeKey({ month: '2026-11', closable: true }, 0)
    expect(key).toMatchObject({ ready: true, asks: false })
    expect(key.label).toBe('Clôturer novembre')
  })

  it('keeps a note trimmed, an empty one as none', () => {
    expect(cleanNote('  Mois calme ')).toBe('Mois calme')
    expect(cleanNote('   ')).toBeNull()
  })

  it('says why a close failed without the server’s words', () => {
    expect(monthCloseFailure(null)).toMatch(/Pas de connexion/)
    expect(monthCloseFailure(409)).toMatch(/a changé/)
    expect(monthCloseFailure(400)).toMatch(/Trop tôt/)
    expect(monthCloseFailure(500)).toBe('Ça n’a pas marché, réessayez')
  })
})

describe('what a month left (#1868)', () => {
  it('was set aside, or came from the savings', () => {
    expect(monthLeft({ flow: { netCents: 12_000 } })).toEqual({
      label: 'Mis de côté',
      cents: 12_000,
    })
    expect(monthLeft({ flow: { netCents: -3_000 } })).toEqual({
      label: 'Pris sur l’épargne',
      cents: 3_000,
    })
  })
})
