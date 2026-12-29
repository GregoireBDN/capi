import { describe, expect, it } from 'vitest'
import {
  factsWithin,
  overLimit,
  retakeLastMonth,
  shortcutWidth,
  takeMost,
} from './amount-shortcut'
import { envelopeMoveFacts } from './panel-facts'

const plain = (text: string | undefined) => text?.replace(/\s/g, ' ')

describe('the key under a figure', () => {
  it('says what it does and how much', () => {
    const all = { cents: 900_00 }
    expect(plain(takeMost({ cents: 6_913_63 }, null).label)).toBe(
      'Prendre le maximum : 6 913,63 €',
    )
    expect(takeMost(all, 50_00)).toMatchObject({ cents: 900_00, on: false })
    expect(takeMost(all, 900_00).on).toBe(true)
  })

  it('takes more room as it says more, to stay on one line', () => {
    expect(shortcutWidth('Prendre le maximum : 6 913,63 €')).toBeGreaterThan(
      shortcutWidth('Prendre le maximum : 900 €'),
    )
  })

  it('stays there, dimmed, while there is nothing to take', () => {
    for (const cents of [null, 0, -12_00])
      expect(takeMost({ cents }, 0)).toEqual({
        label: 'Prendre le maximum',
        cents: 0,
        on: false,
        disabled: true,
      })
  })

  it('offers last month’s amount until the plan follows it', () => {
    const plan = { monthlyIsTarget: true, lastMoved: { movedCents: 900_00 } }
    const key = retakeLastMonth(plan, false)
    expect(plain(key?.label)).toBe('Reprendre le mois dernier : 900 €')
    expect(key).toMatchObject({ cents: 900_00, on: false })
    expect(retakeLastMonth(plan, true)?.on).toBe(true)
    const none = [
      { ...plan, monthlyIsTarget: false },
      { ...plan, lastMoved: { movedCents: 0 } },
      { ...plan, lastMoved: null },
    ]
    for (const other of none) expect(retakeLastMonth(other, false)).toBeNull()
  })
})

describe('the most an amount can be', () => {
  const most = { cents: 900_00, where: 'Livret A' }
  const facts = envelopeMoveFacts('withdraw', { cents: 900_00 }, 1_000_00)

  it('takes the last line’s place, the others stay', () => {
    const said = factsWithin(facts, 1_000_00, most)
    expect(said).toHaveLength(facts.length)
    expect(said[0]).toBe(facts[0])
    expect(plain(`${said[1].label} : ${said[1].value}`)).toBe(
      'Au plus sur Livret A : 900 €',
    )
    expect(said[1].wrong).toBe(true)
    expect(factsWithin(facts, 1_000_00, { cents: 900_00 })[1].label).toBe(
      'Au plus',
    )
  })

  it('says nothing until there is too much', () => {
    expect(factsWithin(facts, 900_00, most)).toBe(facts)
    expect(factsWithin(facts, null, most)).toBe(facts)
    expect(factsWithin(facts, 1_000_00, undefined)).toBe(facts)
    // Not known yet: nothing is wrong.
    expect(overLimit(900_00, { cents: null })).toBe(false)
    expect(overLimit(900_01, most)).toBe(true)
    expect(overLimit(900_00, most)).toBe(false)
  })
})
