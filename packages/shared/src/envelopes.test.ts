import { describe, expect, it } from 'vitest'
import {
  addMonthsTo,
  dueText,
  formatBasisPoints,
  heroCents,
  likelySource,
  monthlyEffort,
  monthsUntil,
  moveError,
  nothingToTake,
  pagePlanText,
  progressParts,
  progressText,
} from './envelopes'
import type { EnvelopeFigures } from './envelopes'
import { formatCents, formatWholeEuros } from './money'

const envelope = (
  over: Partial<Omit<EnvelopeFigures, 'plan'>> & {
    plan?: Partial<EnvelopeFigures['plan']>
  } = {},
): EnvelopeFigures => ({
  targetCents: 1_000_00,
  totalCents: 300_00,
  paidCents: 0,
  estimate: null,
  ...over,
  plan: {
    remainingCents: 700_00,
    reached: false,
    monthsLeft: null,
    targetDatePassed: false,
    requiredMonthlyCents: null,
    ...over.plan,
  },
})

describe('envelopes (#428)', () => {
  it('writes a due date and a split key', () => {
    expect(dueText(null)).toBe('Sans échéance')
    expect(dueText('2027-07-01')).toMatch(/^Pour le 1/)
    expect(formatBasisPoints(2_240)).toBe('22 %')
  })

  it('says what the plan takes only where the bar does not', () => {
    // The bar already says « reste ».
    expect(pagePlanText(envelope())).toBeNull()
    expect(pagePlanText(envelope({ plan: { reached: true } }))).toBeNull()
    expect(pagePlanText(envelope({ targetCents: null }))).toBeNull()
    expect(pagePlanText(envelope({ plan: { targetDatePassed: true } }))).toBe(
      `Échéance passée · il manque ${formatWholeEuros(700_00)}`,
    )
    expect(
      pagePlanText(
        envelope({ plan: { requiredMonthlyCents: 100_00, monthsLeft: 7 } }),
      ),
    ).toBe(`${formatWholeEuros(100_00)} par mois pendant 7 mois`)
    // An itemised envelope has no talk bar.
    expect(
      pagePlanText(
        envelope({ estimate: { totalCents: 1_000_00, paidOutsideCents: 0 } }),
      ),
    ).toBe(`Il manque ${formatWholeEuros(700_00)}`)
  })

  it('gives the monthly effort only while there is one', () => {
    const due = { requiredMonthlyCents: 100_00, monthsLeft: 7 }
    expect(monthlyEffort(envelope({ plan: due }))).toEqual({
      monthlyCents: 100_00,
      months: 7,
    })
    expect(monthlyEffort(envelope())).toBeNull()
    expect(
      monthlyEffort(envelope({ plan: { ...due, reached: true } })),
    ).toBeNull()
    expect(
      monthlyEffort(envelope({ plan: { ...due, targetDatePassed: true } })),
    ).toBeNull()
  })

  it('counts what an itemised envelope paid in its big figure', () => {
    expect(heroCents(envelope())).toBe(300_00)
    expect(
      heroCents(
        envelope({
          paidCents: 100_00,
          estimate: { totalCents: 1_000_00, paidOutsideCents: 50_00 },
        }),
      ),
    ).toBe(450_00)
  })

  it('moves a day by months and counts the month ends to a date', () => {
    expect(addMonthsTo('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonthsTo('2026-11-15', 3)).toBe('2027-02-15')
    expect(monthsUntil('2026-12-24', '2027-03-15')).toBe(3)
    expect(monthsUntil('2026-12-24', '2027-03-31')).toBe(4)
    expect(monthsUntil('2026-12-24', '2026-12-25')).toBe(1)
  })

  it('chooses the account with the most and refuses too much', () => {
    const a = { accountId: 'a', cents: 50_00 }
    const b = { accountId: 'b', cents: 80_00 }
    expect(likelySource([a, b])).toBe(b)
    expect(likelySource([])).toBeUndefined()
    const none = 'Aucun compte n’a d’argent disponible.'
    expect(moveError(true, undefined, 10_00)).toBe(none)
    expect(moveError(true, { accountId: 'c', cents: 0 }, 10_00)).toBe(none)
    expect(moveError(false, undefined, 10_00)).toBe('Rien à retirer.')
    expect(moveError(true, a, null)).toBe('Indiquez un montant.')
    expect(moveError(true, a, 60_00)).toBe(`Au plus ${formatCents(50_00)}.`)
    expect(moveError(true, a, 50_00)).toBeNull()
    // Said as the panel opens, before any amount.
    expect(nothingToTake(true, a)).toBeNull()
    expect(nothingToTake(true, undefined)).toBe(none)
  })
})

describe('an envelope’s progress bar', () => {
  const plain = { targetCents: 1000_00, totalCents: 300_00, paidCents: 50_00 }
  const keys = (parts: { key: string; cents: number }[]) =>
    parts.map(({ key, cents }) => [key, cents])

  it('says what is set aside and what is left', () => {
    const parts = progressParts({ ...plain, estimate: null })
    expect(keys(parts)).toEqual([
      ['held', 300_00],
      ['left', 700_00],
    ])
  })

  it('starts with what is paid once it is itemised', () => {
    const estimate = { totalCents: 1000_00, paidOutsideCents: 20_00 }
    const parts = progressParts({ ...plain, estimate })
    expect(keys(parts)).toEqual([
      ['paid', 70_00],
      ['held', 300_00],
      ['left', 630_00],
    ])
  })

  it('leaves out what is at zero and says the goal is reached', () => {
    const parts = progressParts({
      ...plain,
      totalCents: 1200_00,
      estimate: null,
    })
    expect(keys(parts)).toEqual([['held', 1200_00]])
    expect(progressText(parts)).toContain('objectif atteint')
  })
})
