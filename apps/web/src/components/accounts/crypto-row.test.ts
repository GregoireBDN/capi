import { describe, expect, it } from 'vitest'
import type { AccountListItem } from './AccountList'
import { cryptoRow } from './crypto-row'

const wallet = (over: Partial<AccountListItem>): AccountListItem => ({
  id: 'a',
  name: 'Wallet',
  type: 'crypto',
  institution: 'Plateforme',
  valueCents: 10000,
  valueDate: '2026-10-31',
  gainCents: 1000,
  returnRate: 0.1,
  stale: false,
  ...over,
})

describe('cryptoRow (#713)', () => {
  it('is nothing without a crypto account', () => {
    expect(cryptoRow([])).toBeNull()
  })

  it('names one account « Crypto », opening the Crypto page', () => {
    expect(cryptoRow([wallet({})])).toMatchObject({
      id: 'crypto',
      name: 'Crypto',
      institution: null,
      valueCents: 10000,
      returnRate: 0.1,
      link: 'crypto',
    })
  })

  it('adds several up, with the latest value date', () => {
    const row = cryptoRow([
      wallet({ id: 'a', valueDate: '2026-09-30' }),
      wallet({ id: 'b', valueCents: 2550, gainCents: -50, stale: true }),
    ])
    expect(row).toMatchObject({
      valueCents: 12550,
      valueDate: '2026-10-31',
      gainCents: 950,
      returnRate: null,
      stale: true,
      link: 'crypto',
    })
  })

  it('leaves the gain out when one is unknown', () => {
    const row = cryptoRow([wallet({}), wallet({ id: 'b', gainCents: null })])
    expect(row?.gainCents).toBeNull()
  })
})
