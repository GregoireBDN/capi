import { describe, expect, it } from 'vitest'
import {
  estimatedTotal,
  monthAnswer,
  monthBudgetBar,
  monthColumns,
  monthLeft,
} from './month-answer'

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

describe('the month’s answer (#1900)', () => {
  const flow = (incomeCents: number, expenseCents: number) => ({
    flow: { incomeCents, expenseCents },
  })
  const text = (value?: string) => value?.replace(/\s/g, ' ')

  it('says what was set aside out of the income', () => {
    const answer = monthAnswer(flow(250_000, -210_000))
    expect(answer.label).toBe('Mis de côté')
    expect(text(answer.value)).toBe('+400 €')
    expect(text(answer.beside)).toBe('sur 2 500 €')
    expect(answer.parts).toEqual([
      { key: 'spent', cents: 210_000, label: 'Dépenses' },
      { key: 'saved', cents: 40_000, label: 'Mis de côté' },
    ])
  })

  it('says what came from the savings when more went out', () => {
    const answer = monthAnswer(flow(200_000, -230_000))
    expect(answer.label).toBe('Pris sur l’épargne')
    expect(text(answer.value)).toMatch(/^[-−]300 €$/)
    expect(text(answer.beside)).toBe('2 300 € dépensés')
    expect(answer.parts.map(({ key, cents }) => [key, cents])).toEqual([
      ['earned', 200_000],
      ['taken', 30_000],
    ])
  })

  it('draws no part without money, and no bar for an empty month', () => {
    expect(monthAnswer(flow(100_000, 0)).parts).toHaveLength(1)
    expect(monthAnswer(flow(0, 0))).toMatchObject({
      beside: undefined,
      parts: [],
    })
  })

  it('names the two columns, the same days for a partial month', () => {
    const period = {
      month: '2026-11',
      dataUntil: '2026-11-30',
      status: 'complete' as const,
      throughDay: null,
      previousUntil: null,
    }
    expect(monthColumns('2026-11', period)).toEqual({
      before: 'Oct.',
      now: 'Nov.',
    })
    expect(
      monthColumns('2026-11', {
        ...period,
        status: 'partial',
        dataUntil: '2026-11-13',
        throughDay: 13,
        previousUntil: '2026-10-13',
      }).before,
    ).toBe('1–13 oct.')
  })

  it('fills the budget’s bar, and says by how much it is over', () => {
    const bar = monthBudgetBar({
      spentCents: 30_000,
      targetCents: 40_000,
      over: false,
    })
    expect(bar.share).toBe(0.75)
    expect([text(bar.said), text(bar.rest)]).toEqual(['300 €', '100 €'])
    const over = monthBudgetBar({
      spentCents: 45_000,
      targetCents: 40_000,
      over: true,
    })
    expect(over.over).toBe(true)
    expect(text(over.rest)).toBe('50 € de trop')
  })

  it('sums the estimated values, from two', () => {
    expect(estimatedTotal([{ valueCents: 100 }])).toBeNull()
    expect(estimatedTotal([{ valueCents: 100 }, { valueCents: 250 }])).toBe(350)
  })
})
