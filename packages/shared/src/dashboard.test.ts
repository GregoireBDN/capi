import { describe, expect, it } from 'vitest'
import {
  balanceSections,
  withoutPlacements,
  chosenFirst,
  chosenIds,
  debitDay,
  defaultElements,
  editedLayout,
  hasSettings,
  leftShare,
  missingElements,
  monthEnds,
  newElement,
  owedPeople,
  pickAccounts,
  pickLines,
  shownElements,
  sortByBalance,
  upcomingDebits,
  worthCurve,
  worthPointLabel,
} from './dashboard'
import type { ModuleId } from './modules'

const allOn = () => true
const without = (off: ModuleId) => (id: ModuleId) => id !== off

describe('a saved layout', () => {
  const layout = [
    newElement('todo'),
    newElement('owed'),
    { ...newElement('balances'), hidden: true },
    newElement('net_worth'),
  ]

  it('draws neither a hidden, a retired nor a switched-off element', () => {
    expect(shownElements(layout, allOn).map((w) => w.type)).toEqual([
      'owed',
      'net_worth',
    ])
    expect(
      shownElements(layout, without('shared-expenses')).map((w) => w.type),
    ).toEqual(['net_worth'])
  })

  it('keeps a switched-off module’s element unseen, and drops a retired one', () => {
    const { saved, unseen } = editedLayout(layout, without('shared-expenses'))
    expect(saved.map((w) => w.type)).toEqual(['balances', 'net_worth'])
    expect(unseen.map((w) => w.type)).toEqual(['owed'])
    expect(
      missingElements(
        new Set(saved.map((w) => w.type)),
        unseen,
        without('shared-expenses'),
      ),
    ).not.toContain('owed')
  })

  it('offers what is not placed, never a retired element', () => {
    const missing = missingElements(new Set(['net_worth']), [], allOn)
    expect(missing).toContain('tracked_budgets')
    expect(missing).not.toContain('net_worth')
    expect(missing).not.toContain('forecast')
  })

  it('is today’s dashboard by default', () => {
    expect(defaultElements().map((w) => w.type)).toEqual([
      'tracked_budgets',
      'net_worth',
    ])
  })

  it('has settings only where something is chosen', () => {
    expect(hasSettings('month_flows')).toBe(false)
    expect(hasSettings('owed')).toBe(true)
    expect(hasSettings('upcoming_debits')).toBe(true)
  })
})

describe('what an element shows of a list', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]

  it('takes the chosen lines and accounts in the chosen order', () => {
    const lines = [{ categoryId: 'x' }, { categoryId: 'y' }]
    expect(pickLines(lines, ['y', 'gone', 'x'])).toEqual([lines[1], lines[0]])
    expect(pickAccounts(items, null)).toBe(items)
    expect(pickAccounts(items, ['c', 'a']).map((a) => a.id)).toEqual(['c', 'a'])
  })

  it('lists the chosen ones first, then the hidden ones', () => {
    expect(chosenFirst(items, ['c']).map((a) => a.id)).toEqual(['c', 'a', 'b'])
  })

  it('saves « all » only when everything shows in the usual order', () => {
    expect(chosenIds(items, items, () => true)).toBeNull()
    expect(chosenIds(items, items, (id) => id !== 'b')).toEqual(['a', 'c'])
    expect(
      chosenIds(items, [items[1], items[0], items[2]], () => true),
    ).toEqual(['b', 'a', 'c'])
  })
})

describe('Soldes', () => {
  it('groups accounts in sections, an empty one left out', () => {
    const sections = balanceSections([
      { type: 'crypto' as const },
      { type: 'checking' as const },
    ])
    expect(sections.map((s) => s.title)).toEqual(['Liquidités', 'Crypto'])
  })

  it('leaves to « Placements » the investments it shows on the same dashboard', () => {
    const accounts = [
      { id: 'courant', type: 'checking' as const },
      { id: 'pea', type: 'brokerage' as const },
      { id: 'ledger', type: 'crypto' as const },
    ]
    const ids = (shown: Parameters<typeof withoutPlacements>[1]) =>
      withoutPlacements(accounts, shown).map((account) => account.id)
    // No « Placements » on the dashboard: every account stays.
    expect(ids([{ type: 'balances', accountIds: null }])).toEqual([
      'courant',
      'pea',
      'ledger',
    ])
    expect(ids([{ type: 'investments', accountIds: null }])).toEqual([
      'courant',
    ])
    // Only the ones it was set to show.
    expect(ids([{ type: 'investments', accountIds: ['pea'] }])).toEqual([
      'courant',
      'ledger',
    ])
  })

  it('sorts by balance, an unknown one last', () => {
    const accounts = [
      { balanceCents: 100 },
      { balanceCents: null },
      { balanceCents: 900 },
    ]
    expect(sortByBalance(accounts, 'desc').map((a) => a.balanceCents)).toEqual([
      900,
      100,
      null,
    ])
    expect(sortByBalance(accounts, 'asc').map((a) => a.balanceCents)).toEqual([
      100,
      900,
      null,
    ])
  })

  it('says what is left on a gift card, within 0 and 100', () => {
    expect(leftShare({ balanceCents: 2_500, creditCents: 5_000 })).toBe(50)
    expect(leftShare({ balanceCents: 9_000, creditCents: 5_000 })).toBe(100)
    expect(leftShare({ balanceCents: 100, creditCents: null })).toBe(0)
  })
})

describe('Patrimoine', () => {
  const month = (index: number) => ({
    month: `20${String(10 + Math.floor(index / 12))}-${String((index % 12) + 1).padStart(2, '0')}`,
    netWorthCents: index * 100,
    accounts: [{ accountId: 'a', balanceCents: index }],
  })

  it('reads past month ends, of the chosen accounts when some are', () => {
    const months = [
      { month: '2026-09', netWorthCents: null, accounts: [] },
      month(1),
      month(2),
    ]
    expect(monthEnds(months, null)).toEqual([{ cents: 100, month: '2010-02' }])
    expect(monthEnds(months, new Set(['a']))).toEqual([
      { cents: 1, month: '2010-02' },
    ])
    expect(monthEnds(months, new Set(['other']))).toEqual([])
  })

  it('offers a longer period only once the data goes past the shorter one', () => {
    const year = monthEnds(
      Array.from({ length: 13 }, (_, i) => month(i)),
      null,
    )
    expect(worthCurve(year, 5, 3)).toMatchObject({ periods: [1], period: 1 })
    const two = monthEnds(
      Array.from({ length: 25 }, (_, i) => month(i)),
      null,
    )
    const curve = worthCurve(two, 5, 10)
    expect(curve.periods).toEqual([1, 3])
    expect(curve.period).toBe(3)
    expect(curve.points.at(-1)).toEqual({ cents: 5, month: null })
    expect(worthCurve(two, 5, 1).points).toHaveLength(13)
  })

  it('names a point', () => {
    expect(worthPointLabel({ cents: 1, month: null })).toBe('Aujourd’hui')
    expect(worthPointLabel({ cents: 1, month: '2026-10' })).toBe(
      'Fin oct. 2026',
    )
  })
})

describe('Argent dû', () => {
  it('puts both sides of a person on one row, the most open first', () => {
    const people = owedPeople(
      [
        { contactId: 'c', name: 'Camille', owedCents: 1_000 },
        { contactId: 'm', name: 'Maelis', owedCents: 300 },
      ],
      [{ contactId: 'm', name: 'Maelis', owedCents: 4_000 }],
    )
    expect(people).toEqual([
      { contactId: 'm', name: 'Maelis', toMe: 300, iOwe: 4_000 },
      { contactId: 'c', name: 'Camille', toMe: 1_000, iOwe: 0 },
    ])
  })
})

describe('Prélèvements', () => {
  const item = (nextExpectedDate: string | null, more = {}) => ({
    status: 'confirmed',
    direction: 'debit',
    ended: false,
    accountId: 'a',
    nextExpectedDate,
    ...more,
  })

  it('keeps the confirmed debits of the days asked, soonest first', () => {
    const debits = upcomingDebits(
      [
        item('2026-12-03'),
        item('2026-11-26'),
        item('2026-12-04'),
        item('2026-11-25'),
        item(null),
        item('2026-11-27', { status: 'suggested' }),
        item('2026-11-27', { direction: 'credit' }),
        item('2026-11-27', { ended: true }),
        item('2026-11-27', { accountId: 'b' }),
      ],
      { today: '2026-11-26', days: 7, accountIds: ['a'] },
    )
    expect(debits.map((d) => d.nextExpectedDate)).toEqual([
      '2026-11-26',
      '2026-12-03',
    ])
  })

  it('says the day in a few letters', () => {
    expect(debitDay('2026-11-26', '2026-11-26')).toBe('Aujourd’hui')
    expect(debitDay('2026-11-27', '2026-11-26')).toBe('Demain')
    expect(debitDay('2026-11-28', '2026-11-26')).toBe('Sam. 28')
    expect(debitDay('2026-12-01', '2026-11-26')).toBe('Mar. 1er')
  })
})
