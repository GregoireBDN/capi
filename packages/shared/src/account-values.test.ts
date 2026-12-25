import { describe, expect, it } from 'vitest'
import {
  balanceOnlyAccounts,
  typedBalances,
  valueHistoryKind,
  valueHistorySummary,
  valueNotes,
} from './account-values'
import type { AccountKind } from './dashboard'

describe('valueHistoryKind', () => {
  it('names the values by the kind of account', () => {
    const kind = (type: AccountKind, balanceOnly = false) =>
      valueHistoryKind({ type, balanceOnly })
    expect(kind('checking')).toBe('statements')
    expect(kind('savings', true)).toBe('balances')
    expect(kind('meal_voucher')).toBe('values')
    expect(kind('brokerage')).toBe('values')
    expect(kind('crypto')).toBeNull()
    expect(kind('gift_card')).toBeNull()
  })
})

describe('valueHistorySummary', () => {
  it('counts in the kind’s words', () => {
    expect(valueHistorySummary('balances', 0)).toBe('aucun')
    expect(valueHistorySummary('values', 0)).toBe('aucune')
    expect(valueHistorySummary('statements', 1)).toBe('1 solde')
    expect(valueHistorySummary('values', 3)).toBe('3 valeurs')
  })
})

describe('« Mes soldes »', () => {
  const account = (id: string, more = {}) => ({
    id,
    balanceOnly: true,
    archivedAt: null as string | null,
    ...more,
  })

  it('keeps the open « Solde seul » accounts', () => {
    const list = [
      account('a'),
      account('b', { balanceOnly: false }),
      account('c', { archivedAt: '2026-01-01T00:00:00Z' }),
    ]
    expect(balanceOnlyAccounts(list).map(({ id }) => id)).toEqual(['a'])
  })

  it('reads only the fields typed, in cents', () => {
    const list = [account('a'), account('b'), account('c'), account('d')]
    const read = typedBalances(list, {
      a: '1 234,56',
      b: ' ',
      c: '-',
      d: '-12,5',
    })
    expect(read.map(({ account: { id }, cents }) => [id, cents])).toEqual([
      ['a', 123456],
      ['d', -1250],
    ])
  })

  it('says a text that is no amount', () => {
    expect(typedBalances([account('a')], { a: 'douze' })[0].cents).toBeNull()
  })
})

describe('valueNotes (#1279, #1281)', () => {
  /** Amounts are written with narrow and no-break spaces. */
  const plain = (notes: (string | null)[]) =>
    notes.map((note) => note?.replace(/[\u202f\u00a0]/g, ' ') ?? null)

  const point = (
    date: string,
    contributionsCents: number | null,
    source = 'typed',
    note: string | null = null,
  ) => ({ date, contributionsCents, source, note })
  const snapshots = [
    point('2026-07-31', 90_000),
    point('2026-08-31', 90_000, 'computed'),
    point('2026-09-30', 95_050, 'computed'),
    point('2026-10-31', null, 'estimated', 'à vérifier'),
  ]

  it('says nothing of the invested amount on a cash account', () => {
    expect(valueNotes(snapshots.slice(0, 1))).toEqual([null])
  })

  it('writes the invested amount only where it changed, and the source', () => {
    expect(plain(valueNotes(snapshots, { invested: new Map() }))).toEqual([
      'Investi 900,00 €',
      'D’après vos lignes',
      'D’après vos lignes · Investi 950,50 €',
      'Estimée · à vérifier',
    ])
  })

  it('names the statement of the lines of a day, round amounts short', () => {
    expect(
      plain(
        valueNotes(snapshots, {
          invested: new Map([['2026-07-31', 100_000]]),
          statements: new Map([['2026-08-31', '3 lignes · saisi']]),
          compact: true,
        }).slice(0, 2),
      ),
    ).toEqual(['Investi 1 000 €', '3 lignes · saisi · Investi 900 €'])
  })
})
