import { describe, expect, it } from 'vitest'
import {
  accountsOfPlace,
  atGuideEnd,
  CRYPTO_ADD_START,
  cryptoAdd,
  cryptoAddInto,
  cryptoAddStep,
  placesAdded,
  statementPlace,
} from './crypto-add'
import type { CryptoAdd, CryptoAddAccount, CryptoAddAction } from './crypto-add'
import { cryptoPlaceNamed, typedPlace } from './crypto-places'
import type { CryptoPlace } from './crypto-places'

const account = (
  id: string,
  name: string,
  source: CryptoAddAccount['source'] = 'manual',
  provider: CryptoAddAccount['provider'] = null,
): CryptoAddAccount => ({ id, name, institution: name, source, provider })

const BINANCE = cryptoPlaceNamed('Binance')!
const LEDGER = cryptoPlaceNamed('Ledger')!
const EXODUS = cryptoPlaceNamed('Exodus')!

const play = (...actions: CryptoAddAction[]): CryptoAdd =>
  actions.reduce(cryptoAdd, CRYPTO_ADD_START)
const at = (...actions: CryptoAddAction[]) => cryptoAddStep(play(...actions))
const pick = (
  place: CryptoPlace | null,
  accounts: readonly CryptoAddAccount[] = [],
): CryptoAddAction => ({ do: 'pick', place, accounts })

describe('a place chosen', () => {
  it('opens a platform’s ways, a wallet’s coins, or the list to type', () => {
    expect(at(pick(BINANCE)).screen).toEqual({ at: 'ways' })
    expect(at(pick(LEDGER)).screen).toEqual({ at: 'family' })
    expect(at(pick(typedPlace('Paymium', 'platform'))).screen).toEqual({
      at: 'list',
    })
    expect(at(pick(null)).screen).toEqual({ at: 'list' })
  })

  it('goes to the account the place has, asked from two', () => {
    const one = account('a', 'Binance', 'exchange', 'binance')
    const two = account('b', 'Binance pro', 'exchange', 'binance')
    expect(at(pick(BINANCE, [one]))).toMatchObject({
      screen: { at: 'ways' },
      accountId: 'a',
    })
    expect(at(pick(BINANCE, [one, two])).screen).toEqual({ at: 'which' })
    expect(
      at(pick(BINANCE, [one, two]), { do: 'account', id: 'b' }),
    ).toMatchObject({ screen: { at: 'ways' }, accountId: 'b' })
    expect(
      at(pick(BINANCE, [one, two]), { do: 'account', id: null }),
    ).toMatchObject({ screen: { at: 'ways' }, accountId: null })
  })
})

describe('accountsOfPlace', () => {
  it('never mixes what is read and what is typed', () => {
    const read = account('a', 'Ledger', 'wallet')
    const typed = account('b', 'Ledger')
    const alone = { ...account('c', 'Crypto'), institution: null }
    const all = [read, typed, alone]
    expect(accountsOfPlace(LEDGER, all).map(({ id }) => id)).toEqual(['a'])
    expect(accountsOfPlace(null, all).map(({ id }) => id)).toEqual(['c'])
    expect(accountsOfPlace(LEDGER, all, 'manual')).toEqual([typed])
    expect(placesAdded(all)).toEqual(new Set(['ledger']))
  })
})

describe('coins of a platform typed by hand', () => {
  it('go to an account of their own, and back to its ways', () => {
    const read = account('a', 'Binance', 'exchange', 'binance')
    const typing = play(pick(BINANCE, [read]), { do: 'type', accounts: [read] })
    expect(cryptoAddStep(typing)).toMatchObject({
      screen: { at: 'list' },
      accountId: null,
      place: { name: 'Binance' },
    })
    expect(cryptoAddStep(cryptoAdd(typing, { do: 'back' }))).toMatchObject({
      screen: { at: 'ways' },
      accountId: 'a',
      place: BINANCE,
    })
  })
})

describe('the drawn screens', () => {
  it('lead to the file, the last one being Capi’s', () => {
    let state = play(pick(BINANCE), {
      do: 'go',
      to: { at: 'guide', on: 'site', step: 0 },
    })
    for (let n = 0; n < 4; n += 1) {
      expect(atGuideEnd(cryptoAddStep(state))).toBe(false)
      state = cryptoAdd(state, { do: 'next' })
    }
    expect(atGuideEnd(cryptoAddStep(state))).toBe(true)
    expect(cryptoAdd(state, { do: 'next' })).toBe(state)
  })

  it('lead to the address, then to the field to paste it', () => {
    const state = play(
      pick(LEDGER),
      { do: 'go', to: { at: 'address', family: 'evm', step: 0 } },
      { do: 'next' },
      { do: 'next' },
    )
    expect(cryptoAddStep(state).screen).toEqual({ at: 'paste', family: 'evm' })
    expect(cryptoAddStep(play(pick(EXODUS))).screen).toEqual({ at: 'family' })
  })
})

describe('an account made on the way', () => {
  it('is not the list’s one chose from (#1954)', () => {
    const made = play(
      { do: 'go', to: { at: 'places', kind: 'platform' } },
      pick(null),
      { do: 'made', id: 'new' },
    )
    expect(made.map(({ accountId }) => accountId)).toEqual([null, null, 'new'])
  })

  it('is used by the next try, wherever one goes back to', () => {
    const made = play(
      pick(BINANCE),
      { do: 'go', to: { at: 'read' } },
      { do: 'made', id: 'new' },
      { do: 'back' },
    )
    expect(cryptoAddStep(made).accountId).toBe('new')
    expect(made[0].accountId).toBeNull()
    const gone = cryptoAdd(made, { do: 'made', id: null })
    expect(cryptoAddStep(gone).accountId).toBeNull()
  })

  it('once filled, leaves only the first screen behind it', () => {
    const state = play(
      pick(BINANCE),
      { do: 'go', to: { at: 'read' } },
      { do: 'landed', on: { at: 'end' } },
    )
    expect(cryptoAddStep(state).screen).toEqual({ at: 'end' })
    const back = cryptoAdd(state, { do: 'back' })
    expect(back).toEqual(CRYPTO_ADD_START)
    expect(cryptoAdd(back, { do: 'back' })).toBe(back)
    expect(cryptoAdd(state, { do: 'elsewhere' })).toBe(CRYPTO_ADD_START)
  })
})

describe('opened from an account’s page', () => {
  it('starts on its platform’s ways, the first screen behind', () => {
    const binance = account('a1', 'Mes cryptos', 'exchange', 'binance')
    expect(cryptoAddInto(binance)).toEqual([
      CRYPTO_ADD_START[0],
      { screen: { at: 'ways' }, place: BINANCE, accountId: 'a1' },
    ])
    // Made under that name before its export was read.
    const kraken = account('a2', 'Kraken', 'exchange', 'other')
    expect(statementPlace(kraken)?.provider).toBe('kraken')
  })

  it('starts on the first screen for an account that takes no statement', () => {
    expect(cryptoAddInto(undefined)).toBe(CRYPTO_ADD_START)
    expect(cryptoAddInto(account('a3', 'Binance'))).toBe(CRYPTO_ADD_START)
    expect(
      statementPlace(account('a4', 'Nexo', 'exchange', 'other')),
    ).toBeNull()
  })
})
