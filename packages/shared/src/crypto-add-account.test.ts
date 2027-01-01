import { expect, it } from 'vitest'
import {
  cryptoAddAccounts,
  fileAccountSource,
  newCryptoAccount,
} from './crypto-add-account'
import { cryptoPlaceNamed } from './crypto-places'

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
