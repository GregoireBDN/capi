import { describe, expect, it } from 'vitest'
import {
  budgetTotals,
  chargeDay,
  chargeLabel,
  describeMonth,
  incomeDay,
  incomeLineState,
  isFixedLine,
  lineMonths,
  lineNotes,
  linePaid,
  receivedShare,
  sharedCategoryIds,
  shortAmount,
  usedShare
  
  
} from './budget'
import type {BudgetLine, IncomeLine} from './budget';

/** Amounts carry narrow spaces: plain ones are easier to read in a test. */
const plain = (text: string) => text.replace(/\s/g, ' ')

const line = (over: Partial<BudgetLine> = {}): BudgetLine => ({
  categoryId: 'courses',
  targetCents: 40000,
  spentCents: 10000,
  spentExcludingOneOffsCents: 10000,
  envelopePaidCents: 0,
  remainingCents: 30000,
  note: null,
  prepaid: [],
  envelopes: [],
  ...over,
})

describe('a fixed budget', () => {
  const charges = [{}]
  it('is one whose fixed charges make half of its target', () => {
    expect(
      isFixedLine({ targetCents: 10000 }, { fixedCents: 5000, charges }),
    ).toBe(true)
    expect(
      isFixedLine({ targetCents: 10000 }, { fixedCents: 4999, charges }),
    ).toBe(false)
  })
  it('needs charges and a target', () => {
    expect(isFixedLine({ targetCents: 10000 }, undefined)).toBe(false)
    expect(
      isFixedLine({ targetCents: 10000 }, { fixedCents: 9000, charges: [] }),
    ).toBe(false)
    expect(isFixedLine({ targetCents: 0 }, { fixedCents: 0, charges })).toBe(
      false,
    )
  })
})

describe('a budget line', () => {
  it('keeps the cents under one euro only', () => {
    expect(plain(shortAmount(-50))).toBe('0,50 €')
    expect(plain(shortAmount(123456))).toBe('1 235 €')
  })
  it('names envelopes, prepaid payments, one-offs then its note', () => {
    const notes = lineNotes(
      line({
        spentCents: 30000,
        spentExcludingOneOffsCents: 10000,
        prepaid: [{ amountCents: 12000, termMonths: 12 }],
        envelopes: [{ name: 'Vacances', paidCents: 5000 }],
        note: 'à revoir',
      }),
    ).map(plain)
    expect(notes).toEqual([
      '+ 50 € par Vacances',
      'dont 120,00 € prépayés pour 12 mois',
      'dont exceptionnel 80,00 €',
      'à revoir',
    ])
  })
  it('says nothing when there is nothing to say', () => {
    expect(lineNotes(line())).toEqual([])
  })
  it('counts what the budget paid itself, not its envelopes', () => {
    const paid = linePaid(line({ spentCents: 15000, envelopePaidCents: 5000 }))
    expect(paid.spentCents).toBe(10000)
    expect(paid.share).toBe(0.25)
    expect(paid.over).toBe(false)
  })
  it('is full once over', () => {
    const paid = linePaid(line({ spentCents: 50000, remainingCents: -10000 }))
    expect(paid.over).toBe(true)
    expect(paid.share).toBe(1)
  })
  it('reads what is still to come', () => {
    const paid = linePaid(line(), {
      fixedCents: 20000,
      toComeCents: 800,
      charges: [{}],
    })
    expect(paid.toComeCents).toBe(800)
    expect(plain(paid.text)).toBe('100 € sur 400 €, dont 8 € à venir')
  })
})

describe('a fixed charge', () => {
  it('reads its day', () => {
    expect(chargeDay({ on: '2026-12-01' })).toBe('1er')
    expect(chargeDay({ on: '2026-12-20' })).toBe('20')
  })
  it('says whether it was paid', () => {
    const charge = { name: 'Musicly', amountCents: 800, on: '2026-12-20' }
    expect(plain(chargeLabel({ ...charge, charged: false }))).toBe(
      'Musicly, 8 €, prévu le 20',
    )
    expect(plain(chargeLabel({ ...charge, charged: true }))).toBe(
      'Musicly, 8 €, payé le 20',
    )
  })
})

describe('the big figure', () => {
  const month = {
    items: [
      line(),
      line({
        categoryId: 'sante',
        targetCents: 5000,
        spentCents: 3000,
        envelopePaidCents: 1000,
        remainingCents: 3000,
      }),
    ],
    totals: {
      targetCents: 45000,
      spentCents: 13000,
      envelopePaidCents: 1000,
      remainingCents: 33000,
    },
  }
  it('leaves what envelopes paid out of what was spent', () => {
    expect(budgetTotals(month)).toEqual({
      targetCents: 45000,
      spentCents: 12000,
      remainingCents: 33000,
    })
  })
  it('counts a category that fills a shared line there, never twice', () => {
    const shared = [
      {
        lines: [{ categoryIds: ['courses'] }],
        totals: {
          targetCents: 70000,
          spentCents: 20000,
          remainingCents: 50000,
        },
      },
    ]
    expect([...sharedCategoryIds(shared)]).toEqual(['courses'])
    expect(budgetTotals(month, shared)).toEqual({
      targetCents: 75000,
      spentCents: 22000,
      remainingCents: 53000,
    })
  })
})

describe('a planned income', () => {
  const income = (over: Partial<IncomeLine>): IncomeLine => ({
    plannedCents: 200000,
    status: 'pending',
    ...over,
  })
  it('says where it stands', () => {
    expect(incomeLineState(income({ status: 'received' }))).toEqual({
      text: 'Reçu',
      tone: 'good',
    })
    expect(
      plain(
        incomeLineState(income({ status: 'short', receivedCents: 150000 }))
          .text,
      ),
    ).toBe('Manque 500,00 €')
    expect(incomeLineState(income({ status: 'missing' })).tone).toBe('warning')
    expect(
      plain(
        incomeLineState(income({ status: 'so_far', receivedCents: 1000 })).text,
      ),
    ).toBe('10,00 € reçus')
  })
  it('names the day of one still to come, never shifted', () => {
    const first = income({ expectedOn: '2026-12-01' })
    expect(plain(incomeLineState(first).text)).toBe('Attendu le 1 déc.')
    expect(incomeDay(first)).toBe('le 1')
    expect(
      incomeDay(income({ status: 'received', expectedOn: '2026-12-01' })),
    ).toBeNull()
  })
  it('says when nothing was imported', () => {
    expect(incomeLineState(income({})).text).toBe('Rien d’importé')
  })
  it('fills its bar up to the plan', () => {
    expect(receivedShare({ plannedCents: 1000, receivedCents: 500 })).toBe(0.5)
    expect(receivedShare({ plannedCents: 1000, receivedCents: 5000 })).toBe(1)
    expect(receivedShare({ plannedCents: 0, receivedCents: 5000 })).toBe(0)
  })
})

describe("a budget's last months", () => {
  const cell = (month: string, targetCents: number | null) => ({
    month,
    spentCents: 42000,
    targetCents,
  })
  it('reads a month', () => {
    expect(
      plain(describeMonth({ ...cell('2026-07', 45000), status: 'over' })),
    ).toBe('juillet 2026 : 420,00 € sur 450,00 €, dépassé')
    expect(plain(describeMonth(cell('2026-07', null)))).toBe(
      'juillet 2026 : 420,00 €, sans budget',
    )
  })
  it('fills a bar up to the target', () => {
    expect(usedShare(cell('2026-07', 84000))).toBe(0.5)
    expect(usedShare(cell('2026-07', 100))).toBe(1)
    expect(usedShare(cell('2026-07', null))).toBe(0)
  })
  it('shows the month, then the four budgeted months before it', () => {
    const months = [
      cell('2026-06', 100),
      cell('2026-07', 100),
      cell('2026-08', null),
      cell('2026-09', 100),
      cell('2026-10', 100),
      cell('2026-11', 100),
      cell('2026-12', 100),
    ]
    const shown = lineMonths(months)
    expect(shown?.now.month).toBe('2026-12')
    expect(shown?.before.map((c) => c.month)).toEqual([
      '2026-11',
      '2026-10',
      '2026-09',
      '2026-07',
    ])
    expect(lineMonths([])).toBeNull()
  })
})
