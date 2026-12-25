import { describe, expect, it } from 'vitest'
import {
  belowThresholdWords,
  estimateWords,
  isProjectedAccount,
  itemsByDay,
  lateNote,
  parseThreshold,
  storedThreshold,
  thresholdToInput,
} from './forecast'

describe('parseThreshold', () => {
  it('reads the unsigned amount into cents with its sign', () => {
    expect(parseThreshold('150', 'in')).toBe(15_000)
    expect(parseThreshold('1 000,5 €', 'in')).toBe(100_050)
    expect(parseThreshold('200,50', 'out')).toBe(-20_050)
    expect(parseThreshold('0', 'out')).toBe(0)
    expect(parseThreshold('abc', 'in')).toBeNull()
    expect(parseThreshold('1,234', 'in')).toBeNull()
    expect(parseThreshold('', 'out')).toBeNull()
    expect(parseThreshold('1000000001', 'out')).toBeNull()
  })

  it('prints cents back unsigned, with their sign', () => {
    expect(thresholdToInput(-20_050)).toEqual({ amount: '200,50', sign: 'out' })
    expect(thresholdToInput(15_000)).toEqual({ amount: '150', sign: 'in' })
  })
})

describe('storedThreshold', () => {
  it('reads a kept threshold, 0 € when it is not one', () => {
    expect(storedThreshold('-15000')).toBe(-15_000)
    expect(storedThreshold(null)).toBe(0)
    expect(storedThreshold('')).toBe(0)
    expect(storedThreshold('not a number')).toBe(0)
    expect(storedThreshold('1e30')).toBe(0)
  })
})

describe('the forecast in words', () => {
  it('projects only imported bank accounts still open', () => {
    const account = { type: 'checking', balanceOnly: false, archivedAt: null }
    expect(isProjectedAccount(account)).toBe(true)
    expect(isProjectedAccount({ ...account, type: 'savings' })).toBe(true)
    expect(isProjectedAccount({ ...account, balanceOnly: true })).toBe(false)
    expect(isProjectedAccount({ ...account, type: 'brokerage' })).toBe(false)
    expect(
      isProjectedAccount({ ...account, archivedAt: '2026-01-01T00:00:00Z' }),
    ).toBe(false)
  })

  it('warns only when the projection goes under the threshold', () => {
    const lowest = { date: '2026-11-20', balanceCents: -1_250 }
    expect(
      belowThresholdWords({ thresholdCents: 0, belowThreshold: null, lowest }),
    ).toBeNull()
    expect(
      belowThresholdWords({
        thresholdCents: 0,
        belowThreshold: { date: '2026-11-18' },
        lowest,
      }),
    ).toEqual({
      title: 'Solde sous 0,00\u00a0€ le mer. 18 nov.',
      note: 'Point bas prévu : -12,50\u00a0€ le ven. 20 nov.',
    })
  })

  it('groups the expected items by day, in order', () => {
    const item = (id: string, date: string, expectedDate = date) => ({
      recurringItemId: id,
      date,
      expectedDate,
    })
    const days = itemsByDay({
      today: '2026-11-16',
      items: [
        item('a', '2026-11-16', '2026-11-12'),
        item('b', '2026-11-17'),
        item('c', '2026-11-16'),
      ],
    })
    expect(
      days.map((day) => [day.day, day.relative, day.items.length]),
    ).toEqual([
      ['lun. 16 nov.', 'aujourd’hui', 2],
      ['mar. 17 nov.', 'demain', 1],
    ])
    expect(lateNote(days[0].items[0])).toBe('Prévu le jeu. 12 nov.')
    expect(lateNote(days[1].items[0])).toBeNull()
  })

  it('says nothing of an estimate that covers no day', () => {
    const estimate = {
      days: 0,
      dailyCents: 4_200,
      totalCents: 0,
      basedOnFrom: '2026-08-01',
      basedOnTo: '2026-10-31',
    }
    expect(estimateWords(null)).toBeNull()
    expect(estimateWords(estimate)).toBeNull()
    expect(
      estimateWords({ ...estimate, days: 10, totalCents: 42_000 }),
    ).toMatchObject({ note: '~ 42\u00a0€ par jour', totalCents: 42_000 })
  })
})
