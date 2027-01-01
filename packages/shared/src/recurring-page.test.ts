import { describe, expect, it } from 'vitest'
import { groupItems } from './recurring'
import { recurringItem } from './recurring.fixture'
import {
  afterNextCharge,
  byCategory,
  byMonthlyShare,
  countedItems,
  dueRenewals,
  endHint,
  endSummary,
  endWhen,
  isCalendarDate,
  nextDate,
  payingAccounts,
  prepaidProgress,
  recurringParts,
  rowAmount,
  sameCharges,
  savedMessage,
  sectionMonthlyCents,
  seenDays,
  unfollowedExplain,
} from './recurring-page'

const TODAY = '2026-06-10'

describe('byCategory', () => {
  const filed = (
    id: string,
    categoryName: string | null,
    ownYearlyCostCents: number,
  ) => ({
    ...recurringItem({ id, categoryId: categoryName, ownYearlyCostCents }),
    categoryName,
  })

  it('files the items under their category, the dearest first', () => {
    const groups = byCategory([
      filed('video', 'Loisirs', 12_000),
      filed('unfiled', null, 90_000),
      filed('cloud', 'Numérique', 36_000),
      filed('music', 'Loisirs', 18_000),
    ])
    expect(
      groups.map(({ title, items, monthlyCents }) => [
        title,
        items.map(({ id }) => id),
        monthlyCents,
      ]),
    ).toEqual([
      ['Numérique', ['cloud'], null],
      ['Loisirs', ['music', 'video'], 2_500],
      ['Sans catégorie', ['unfiled'], null],
    ])
  })
})

describe('payingAccounts', () => {
  const accounts = [{ id: 'main' }, { id: 'second' }, { id: 'savings' }]

  it('names the accounts paying the debits when there are several', () => {
    const debits = [
      { accountId: 'main' },
      { accountId: 'second' },
      { accountId: 'main' },
    ]
    expect([...payingAccounts(debits, accounts).keys()]).toEqual([
      'main',
      'second',
    ])
  })

  it('says nothing while one account pays everything', () => {
    const debits = [{ accountId: 'main' }, { accountId: 'main' }]
    expect(payingAccounts(debits, accounts).size).toBe(0)
  })
})

describe('recurringParts', () => {
  it('splits the counted debits without counting one twice', () => {
    const groups = groupItems([
      recurringItem({
        id: 'a',
        isSubscription: true,
        ownYearlyCostCents: 12_000,
      }),
      recurringItem({ id: 'b', ownYearlyCostCents: 60_000 }),
      recurringItem({ id: 'c', ownYearlyCostCents: 24_000, active: false }),
    ])
    expect(recurringParts(groups)).toEqual([
      {
        key: 'subscriptions',
        count: 1,
        yearlyCents: 12_000,
        monthlyCents: 1_000,
      },
      { key: 'fixed', count: 1, yearlyCents: 60_000, monthlyCents: 5_000 },
    ])
  })

  it('leaves a cancelled or inactive item out of a section', () => {
    const items = [
      recurringItem({ ownYearlyCostCents: 12_000 }),
      recurringItem({ ownYearlyCostCents: 12_000, ended: true }),
      recurringItem({ ownYearlyCostCents: 12_000, active: false }),
    ]
    expect(countedItems(items)).toHaveLength(1)
    expect(sectionMonthlyCents(items)).toBe(1_000)
  })

  it('shows the biggest monthly cost first, then by name', () => {
    const sorted = byMonthlyShare([
      recurringItem({ name: 'Zèbre', ownYearlyCostCents: 12_000 }),
      recurringItem({ name: 'Abri', ownYearlyCostCents: 12_000 }),
      recurringItem({ name: 'Loyer', ownYearlyCostCents: 120_000 }),
    ])
    expect(sorted.map(({ name }) => name)).toEqual(['Loyer', 'Abri', 'Zèbre'])
  })
})

describe('a row', () => {
  it('shows a period’s amount with its period, a month’s alone', () => {
    expect(rowAmount(recurringItem()).unit).toBeNull()
    const yearly = rowAmount(
      recurringItem({ cadence: 'yearly', typicalAmountCents: 4_800 }),
    )
    expect(yearly.amount).toContain('48,00')
    expect(yearly.unit).toBe('an')
    expect(rowAmount(recurringItem({ amountType: 'variable' })).amount).toMatch(
      /^~ /,
    )
    expect(rowAmount(recurringItem({ direction: 'credit' })).amount).toMatch(
      /^\+/,
    )
  })

  it('writes the owner’s part of a shared item, as its section counts it', () => {
    const shared = recurringItem({
      ownYearlyCostCents: 6_000,
      share: {
        contactId: 'c-1',
        contactName: 'Camille',
        bps: 5_000,
        amountCents: null,
        from: '2026-01-01',
      },
    })
    expect(rowAmount(shared).amount).toContain('5,00')
    // By its category (#1879): no share of its own, still his part.
    const byCategory = recurringItem({ ownYearlyCostCents: 6_000 })
    expect(rowAmount(byCategory).amount).toContain('5,00')
  })

  it('says when the next charge comes, soon under ten days', () => {
    expect(
      nextDate(recurringItem({ nextExpectedDate: '2026-06-15' }), TODAY)?.kind,
    ).toBe('soon')
    expect(
      nextDate(recurringItem({ nextExpectedDate: '2026-07-15' }), TODAY)?.kind,
    ).toBe('plain')
  })

  it('shows an end that comes before the next charge', () => {
    const item = recurringItem({
      nextExpectedDate: '2026-07-15',
      endedOn: '2026-07-01',
    })
    expect(nextDate(item, TODAY)?.kind).toBe('end')
  })

  it('says an inactive series was last seen', () => {
    const item = recurringItem({ active: false, lastSeenDate: '2026-01-10' })
    expect(nextDate(item, TODAY)?.kind).toBe('inactive')
  })
})

describe('a prepaid term', () => {
  const prepaid = recurringItem({
    termMonths: 12,
    lastSeenDate: '2026-01-01',
    renewalDate: '2027-01-01',
    renewalReminder: true,
  })

  it('runs from its payment to its renewal', () => {
    expect(prepaidProgress(prepaid, '2026-01-01')).toBe(0)
    expect(prepaidProgress(prepaid, '2027-03-01')).toBe(1)
    expect(prepaidProgress(recurringItem(), TODAY)).toBeNull()
  })

  it('asks to be kept or cancelled when its reminder is due', () => {
    expect(dueRenewals([prepaid, recurringItem()])).toEqual([prepaid])
  })
})

describe('a cancellation', () => {
  it('lets the next charge through: the day after it', () => {
    expect(
      afterNextCharge(recurringItem({ nextExpectedDate: '2026-06-30' }), TODAY),
    ).toBe('2026-07-01')
  })

  it('ends a prepaid plan on its renewal day', () => {
    const item = recurringItem({
      nextExpectedDate: '2026-12-01',
      termMonths: 12,
    })
    expect(afterNextCharge(item, TODAY)).toBe('2026-12-01')
  })

  it('has no such day when no charge is expected any more', () => {
    expect(
      afterNextCharge(recurringItem({ nextExpectedDate: '2026-06-01' }), TODAY),
    ).toBeNull()
  })

  it('says the day chosen in a few words (#1268)', () => {
    const item = recurringItem({ nextExpectedDate: '2026-06-30' })
    expect(endSummary(item, TODAY, TODAY)).toBe('Aujourd’hui')
    expect(endWhen(item, '2026-07-01', TODAY)).toBe('next')
    expect(endSummary(item, '2026-07-01', TODAY)).toBe('Après le 30 juin')
    expect(endSummary(item, '2026-05-02', TODAY)).toBe('2 mai')
    expect(endSummary(item, '', TODAY)).toBe('Choisir')
    const prepaid = recurringItem({
      nextExpectedDate: '2026-12-01',
      termMonths: 12,
    })
    expect(endSummary(prepaid, '2026-12-01', TODAY)).toBe('Au renouvellement')
  })

  it('says until when it still counts', () => {
    expect(endHint('2026-07-01', TODAY)).toBe('Dernier jour compté : 30 juin')
    expect(endHint(TODAY, TODAY)).toBe('Il sort des totaux dès maintenant.')
    expect(endHint('2026-05-02', TODAY)).toBe(
      'Il sort des totaux dès maintenant.',
    )
  })

  it('refuses a day that does not exist', () => {
    expect(isCalendarDate('2026-02-28')).toBe(true)
    expect(isCalendarDate('2026-02-30')).toBe(false)
    expect(isCalendarDate('30/02/2026')).toBe(false)
  })
})

describe('savedMessage', () => {
  const saved = { name: 'Exemple', termMonths: null }

  it('says what the save did', () => {
    expect(savedMessage(saved)).toBe('Enregistré · Exemple')
    expect(savedMessage(saved, 'confirmed')).toBe('Confirmé · Exemple')
    expect(savedMessage(saved, 'dismissed')).toBe('Ignoré · Exemple')
    expect(savedMessage({ ...saved, termMonths: 12 }, 'confirmed')).toBe(
      'Confirmé, payé chaque année · Exemple',
    )
  })
})

describe('sameCharges', () => {
  it('brings the charges of the series at the same price', () => {
    const expense = {
      transactionId: 't3',
      amountCents: 999,
      occurrences: [
        { transactionId: 't3', amountCents: 999 },
        { transactionId: 't2', amountCents: 999 },
        { transactionId: 't1', amountCents: 799 },
      ],
    }
    expect(sameCharges(expense)).toEqual(['t3', 't2'])
  })

  it('always brings the expense itself', () => {
    expect(
      sameCharges({ transactionId: 't1', amountCents: 999, occurrences: [] }),
    ).toEqual(['t1'])
  })
})

describe('an unfollowed expense (#1268)', () => {
  const expense = {
    bookingDate: '2026-06-04',
    occurrences: [{ date: '2026-06-04' }, { date: '2026-05-04' }],
    looksLike: null,
  }

  it('reads the days it was charged, oldest first, four at most', () => {
    expect(seenDays(expense)).toEqual(['2026-05-04', '2026-06-04'])
    expect(seenDays({ ...expense, occurrences: [] })).toEqual(['2026-06-04'])
    const many = ['01', '02', '03', '04', '05'].map((month) => ({
      date: `2026-${month}-04`,
    }))
    expect(seenDays({ ...expense, occurrences: many })).toHaveLength(4)
  })

  it('says what it looks like to a screen reader', () => {
    const like = { name: 'Musicly', amountCents: 799, day: 1 }
    expect(unfollowedExplain({ ...expense, looksLike: like })).toBe(
      'Il ressemble à Musicly, 7,99\u00a0€ le 1er du mois.',
    )
  })
})
