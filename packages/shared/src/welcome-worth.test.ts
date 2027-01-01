import { describe, expect, it } from 'vitest'
import {
  hasInvested,
  isEmptyBankAccount,
  withCoinsWorth,
  worthFamily,
  worthGroups,
  worthHeld,
  worthParts,
  worthTotal,
} from './welcome-worth'
import type { HeldAccount, WorthAccount } from './welcome-worth'

const accounts: WorthAccount[] = [
  { type: 'checking', balanceCents: 124_000 },
  { type: 'savings', balanceCents: 250_000 },
  { type: 'savings', balanceCents: 50_000 },
  { type: 'brokerage', balanceCents: 800_000 },
]

describe('« Tu as »', () => {
  it('adds every account, an unknown value for nothing', () => {
    expect(worthTotal(accounts)).toBe(1_224_000)
    expect(
      worthTotal([...accounts, { type: 'crypto', balanceCents: null }]),
    ).toBe(1_224_000)
  })

  it('counts coins just added, before their first close', () => {
    const coins = [
      { id: 'kraken', type: 'crypto' as const, balanceCents: null },
      { id: 'ledger', type: 'crypto' as const, balanceCents: 40_000 },
      { id: 'unpriced', type: 'crypto' as const, balanceCents: null },
      { id: 'bank', type: 'checking' as const, balanceCents: 10_000 },
    ]
    const now = [
      { accountId: 'kraken', valueCents: 70_000 },
      { accountId: 'ledger', valueCents: 45_000 },
      { accountId: 'unpriced', valueCents: 0 },
    ]
    expect(
      withCoinsWorth(coins, now).map(({ balanceCents }) => balanceCents),
    ).toEqual([70_000, 45_000, null, 10_000])
    expect(withCoinsWorth(coins, undefined)).toEqual(coins)
  })

  it('cuts the bar in families, none for what is empty or below zero', () => {
    expect(worthParts(accounts)).toEqual([
      { key: 'liquid', label: 'Liquidités', value: 424_000 },
      { key: 'invested', label: 'Investissements', value: 800_000 },
    ])
    expect(worthParts([{ type: 'checking', balanceCents: -5_000 }])).toEqual([])
  })

  it('puts every kind under its family, none left out', () => {
    const groups = worthGroups()
    expect(groups.map(({ label }) => label)).toEqual([
      'Liquidités',
      'Investissements',
    ])
    expect(groups[0]?.lines.map(({ kind }) => kind)).toEqual([
      'checking',
      'savings',
      'meal_voucher',
    ])
    expect(groups.flatMap(({ lines }) => lines)).toHaveLength(8)
  })

  it('offers only what was kept: no family without Placements', () => {
    const groups = worthGroups(() => false)
    expect(groups.map(({ key }) => key)).toEqual(['liquid'])
  })

  it('puts the kinds closed to the account last, to come', () => {
    const closed = ['brokerage', 'securities', 'crypto']
    const isClosed = (kind: string) => closed.includes(kind)
    // Their own modules are never on: they follow Placements.
    const own = ['pea', 'securities', 'crypto']
    const [, invested] = worthGroups((id) => !own.includes(id), isClosed)
    expect(invested.lines.map(({ kind, soon }) => soon || kind)).toEqual([
      'employee_savings',
      'life_insurance',
      true,
      true,
      true,
    ])
    expect(
      worthGroups(
        (id) =>
          ![
            ...own,
            'investments',
            'life-insurance',
            'employee-savings',
          ].includes(id),
        isClosed,
      ),
    ).toHaveLength(1)
  })

  it('knows when something is already invested', () => {
    expect(hasInvested(accounts)).toBe(true)
    expect(hasInvested([{ type: 'savings' }, { type: 'checking' }])).toBe(false)
  })

  it('lists the accounts in the order of the kinds, each one a line', () => {
    const held = (type: HeldAccount['type'], known = true): HeldAccount => ({
      type,
      balanceCents: known ? 1_000 : null,
      balanceDate: known ? '2026-11-27' : null,
    })
    const types = (all: HeldAccount[]) => worthHeld(all).map(({ type }) => type)
    expect(
      types([
        held('crypto'),
        held('savings'),
        held('checking'),
        held('savings'),
      ]),
    ).toEqual(['checking', 'savings', 'savings', 'crypto'])
    // A statement dropped leaves an empty bank account, a crypto without a
    // price is still one's own.
    expect(types([held('checking', false), held('crypto', false)])).toEqual([
      'crypto',
    ])
    expect(isEmptyBankAccount(held('savings', false))).toBe(true)
    expect(isEmptyBankAccount(held('savings'))).toBe(false)
    expect(worthFamily('brokerage')).toBe('invested')
  })
})
