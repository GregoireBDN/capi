import { expect, it } from 'vitest'
import {
  cryptoAccountLine,
  cryptoAddAccounts,
  fileAccountSource,
  newCryptoAccount,
} from './crypto-add-account'
import { cryptoPlaceNamed } from './crypto-places'
import { formatWholeEuros } from './money'

const account = (name: string, body = {}) => ({
  id: name,
  name,
  type: 'crypto',
  institution: null,
  archivedAt: null,
  cryptoSource: 'manual' as const,
  cryptoProvider: null,
  ...body,
})

it('keeps the open crypto accounts', () => {
  const kept = cryptoAddAccounts([
    account('Crypto'),
    account('Ancien', { archivedAt: '2026-01-01' }),
    account('Livret', { type: 'savings' }),
  ])
  expect(kept.map(({ name }) => name)).toEqual(['Crypto'])
})

it('names an account after its place, never like another (#1954)', () => {
  const taken = cryptoAddAccounts([account('Kraken'), account('Crypto')])
  const kraken = cryptoPlaceNamed('Kraken')
  expect(newCryptoAccount(kraken, taken)).toMatchObject({
    name: 'Kraken 2',
    institution: 'Kraken',
  })
  expect(newCryptoAccount(null, [])).toEqual({
    name: 'Crypto',
    type: 'crypto',
    institution: null,
  })
  expect(fileAccountSource(kraken).cryptoProvider).toBe('kraken')
  expect(fileAccountSource(null).cryptoProvider).toBe('other')
})

it('sums an account up in one line, never at « 0 € » (#1954)', () => {
  const line = (body = {}) =>
    cryptoAccountLine({
      name: 'Kraken 2',
      institution: 'Kraken',
      source: 'exchange',
      valueCents: 0,
      holdingCount: 2,
      ...body,
    })
  expect(line()).toMatchObject({
    place: { id: 'kraken' },
    words: '2 cryptos',
    amount: 'Sans prix',
  })
  expect(line({ holdingCount: 1, valueCents: 120_000 })).toMatchObject({
    words: '1 crypto',
    amount: formatWholeEuros(120_000),
  })
  expect(line({ source: 'wallet', holdingCount: 0 })).toMatchObject({
    words: 'Adresse gardée',
    amount: undefined,
  })
  expect(line({ name: 'Crypto', institution: null }).place).toBeNull()
  expect(line({ institution: 'Paymium' }).place?.initials).toBe('P')
})
