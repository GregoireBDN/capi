import { describe, expect, it } from 'vitest'
import {
  withCoinsWorth,
  worthGroups,
  worthLines,
  worthParts,
  worthTotal,
} from './welcome-worth'
import type { WorthAccount } from './welcome-worth'

const accounts: WorthAccount[] = [
  { type: 'checking', balanceCents: 124_000 },
  { type: 'savings', balanceCents: 250_000 },
  { type: 'savings', balanceCents: 50_000 },
  { type: 'brokerage', balanceCents: 800_000 },
]
const line = (kind: string, from = accounts) =>
  worthLines(from).find((one) => one.kind === kind)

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
    const groups = worthGroups(accounts)
    expect(groups.map(({ label }) => label)).toEqual([
      'Liquidités',
      'Investissements',
    ])
    expect(groups[0]?.lines.map(({ kind }) => kind)).toEqual([
      'savings',
      'checking',
      'meal_voucher',
    ])
    expect(groups.flatMap(({ lines }) => lines)).toHaveLength(8)
  })

  it('puts the kinds closed to the account last, to come', () => {
    const closed = ['brokerage', 'securities', 'crypto']
    const [, invested] = worthGroups([], (kind) => closed.includes(kind))
    expect(invested.lines.map(({ kind, soon }) => soon || kind)).toEqual([
      'employee_savings',
      'life_insurance',
      true,
      true,
      true,
    ])
  })

  it('has one line a kind, with what it holds', () => {
    expect(worthLines(accounts)).toHaveLength(8)
    expect(line('savings')).toMatchObject({ added: true, cents: 300_000 })
    expect(line('crypto')).toMatchObject({ added: false, cents: null })
  })

  it('keeps the first checking account for the total only', () => {
    expect(line('checking')).toEqual({
      kind: 'checking',
      label: 'Autre compte courant',
      added: false,
      cents: null,
    })
    expect(
      line('checking', [
        ...accounts,
        { type: 'checking', balanceCents: 10_000 },
      ]),
    ).toMatchObject({ added: true, cents: 10_000 })
  })

  it('shows a kind as added while its value is unknown', () => {
    expect(line('crypto', [{ type: 'crypto', balanceCents: null }])).toEqual({
      kind: 'crypto',
      label: 'Crypto',
      added: true,
      cents: null,
    })
  })
})
