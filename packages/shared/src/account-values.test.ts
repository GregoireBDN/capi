import { describe, expect, it } from 'vitest'
import {
  accountsDue,
  balanceOnlyAccounts,
  dueText,
  isValuedByHand,
  savesBalancesAt,
  titlesDue,
  typedBalances,
  valueHistoryKind,
  valueHistorySummary,
  valueRemoval,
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

  it('goes to the next account, and saves on the last', () => {
    const list = [account('a'), account('b'), account('c')]
    expect(savesBalancesAt(list, {}, 0)).toBe(false)
    expect(savesBalancesAt(list, { a: '10' }, 1)).toBe(false)
    expect(savesBalancesAt(list, {}, 2)).toBe(true)
    expect(savesBalancesAt([account('a')], {}, 0)).toBe(true)
  })

  it('saves at once where every other account is typed', () => {
    const list = [account('a'), account('b'), account('c')]
    expect(savesBalancesAt(list, { b: '10', c: '20' }, 0)).toBe(true)
  })
})

describe('accountsDue (#1868)', () => {
  const account = (
    type: AccountKind,
    group: string,
    balanceOnly: boolean,
    stale = true,
  ) => ({ type, group, balanceOnly, stale })
  const typed = account('savings', 'cash', true)
  const insurance = account('life_insurance', 'investments', false)
  const pea = account('brokerage', 'investments', false)
  const all = [
    typed,
    insurance,
    pea,
    account('securities', 'investments', false, false),
    account('savings', 'cash', true, false),
    account('checking', 'cash', false),
    account('crypto', 'investments', false),
  ]

  it('asks for old balances typed by hand, and old values', () => {
    expect(accountsDue('solde', all)).toEqual([typed])
    expect(accountsDue('valeur', all)).toEqual([insurance])
  })

  it('never asks for the value of a PEA or a compte-titres (#1955)', () => {
    expect(titlesDue(all)).toEqual([pea])
    expect(isValuedByHand('brokerage')).toBe(false)
    expect(isValuedByHand('securities')).toBe(false)
    expect(isValuedByHand('employee_savings')).toBe(true)
  })
})

describe('valueRemoval (#1955)', () => {
  it('takes off what was typed, or the statement behind a value', () => {
    expect(valueRemoval('typed', true)).toBe('value')
    expect(valueRemoval('computed', true)).toBe('statement')
    expect(valueRemoval('computed', false)).toBeNull()
    expect(valueRemoval('estimated', false)).toBeNull()
  })
})

describe('dueText', () => {
  it('says what is old in a few words, and whether it is typed by hand', () => {
    expect(dueText('brokerage', true)).toBe('Prix à mettre à jour')
    expect(dueText('securities', false)).toBe('Prix pas à jour')
    expect(dueText('life_insurance', true)).toBe('Valeur à mettre à jour')
    expect(dueText('crypto', false)).toBe('Cours pas à jour')
  })
})
