import { describe, expect, it } from 'vitest'
import {
  bitcoinKeyWords,
  contractError,
  cryptoProviderName,
  cryptoSourceBody,
  EMPTY_CRYPTO_SOURCE,
  EMPTY_WALLET_KEY,
  guessCryptoSource,
  keyRecapLabel,
  keyScanText,
  keySubtitle,
  keyTitle,
  OTHER_PROVIDER,
  sourceChangeRefusal,
  tokenDetails,
  tokenRefusal,
  validateCryptoSource,
  validateWalletKey,
  walletKeyBody,
} from './crypto-wallet-keys'
import type { SavedWalletKey } from './crypto-wallet-keys'

// Synthetic keys: an all-zero address, and letters that only have the shape.
const EVM = '0x0000000000000000000000000000000000000001'
const XPUB = `xpub${'A'.repeat(107)}`
const ZPUB = `zpub${'A'.repeat(107)}`

const saved = (overrides: Partial<SavedWalletKey> = {}): SavedWalletKey => ({
  family: 'bitcoin',
  publicKey: ZPUB,
  chains: ['bitcoin'],
  label: null,
  format: 'zpub',
  addressTypes: ['native_segwit'],
  detectingAddressType: false,
  scans: [],
  ...overrides,
})

describe('a public key as it is typed', () => {
  it('asks for a key, and a chain for an address read on EVM chains', () => {
    expect(validateWalletKey(EMPTY_WALLET_KEY).publicKey).toMatch(/Collez/)
    expect(
      validateWalletKey({ ...EMPTY_WALLET_KEY, publicKey: EVM, chains: [] }),
    ).toEqual({ chains: 'Choisissez au moins un réseau' })
    expect(validateWalletKey({ ...EMPTY_WALLET_KEY, publicKey: EVM })).toEqual(
      {},
    )
  })

  it('sends the chains of an address, Bitcoin and the type of an xpub', () => {
    expect(
      walletKeyBody({
        ...EMPTY_WALLET_KEY,
        publicKey: ` ${EVM} `,
        chains: ['ethereum', 'base'],
        label: ' Principal ',
      }),
    ).toEqual({
      publicKey: EVM,
      chains: ['ethereum', 'base'],
      label: 'Principal',
    })
    expect(
      walletKeyBody({
        ...EMPTY_WALLET_KEY,
        publicKey: XPUB,
        addressType: 'legacy',
      }),
    ).toEqual({
      publicKey: XPUB,
      chains: ['bitcoin'],
      label: null,
      addressType: 'legacy',
    })
    expect(walletKeyBody({ ...EMPTY_WALLET_KEY, publicKey: ZPUB })).toEqual({
      publicKey: ZPUB,
      chains: ['bitcoin'],
      label: null,
    })
  })

  it('says what a Bitcoin key reads, except an xpub whose type is asked', () => {
    expect(bitcoinKeyWords(ZPUB)).toBe('Bitcoin · Native SegWit (bc1q…).')
    expect(bitcoinKeyWords(XPUB)).toBeNull()
    expect(bitcoinKeyWords(EVM)).toBeNull()
  })
})

describe('where a crypto account comes from', () => {
  const wallet = {
    ...EMPTY_CRYPTO_SOURCE,
    cryptoKind: 'wallet' as const,
    provider: 'Ledger',
  }

  it('asks for the kind, the name, then each key once', () => {
    expect(validateCryptoSource(EMPTY_CRYPTO_SOURCE).cryptoKind).toBeDefined()
    expect(validateCryptoSource({ ...wallet, provider: '' }).provider).toBe(
      'Choisissez le wallet',
    )
    expect(
      validateCryptoSource({ ...wallet, provider: OTHER_PROVIDER })
        .otherProvider,
    ).toBe('Indiquez son nom')
    // Keys are only checked where the source is set.
    expect(validateCryptoSource(wallet)).toEqual({})
    const twice = {
      ...wallet,
      walletKeys: [
        { ...EMPTY_WALLET_KEY, publicKey: EVM },
        {
          ...EMPTY_WALLET_KEY,
          publicKey: EVM.toUpperCase().replace('0X', '0x'),
        },
      ],
    }
    expect(
      validateCryptoSource(twice, { withSource: true }).walletKeys?.[1]
        .publicKey,
    ).toBe('Cette clé est déjà saisie ci-dessus')
  })

  it('names it and builds what is sent', () => {
    expect(cryptoProviderName(wallet)).toBe('Ledger')
    const from = (provider: string, otherProvider = '') =>
      cryptoSourceBody({
        ...EMPTY_CRYPTO_SOURCE,
        cryptoKind: 'exchange',
        provider,
        otherProvider,
      })
    expect(from('Kraken')).toEqual({
      cryptoSource: 'exchange',
      cryptoProvider: 'kraken',
    })
    expect(from(OTHER_PROVIDER, 'Nexo').cryptoProvider).toBe('other')
    expect(
      cryptoSourceBody({
        ...wallet,
        walletKeys: [{ ...EMPTY_WALLET_KEY, publicKey: EVM }],
      }),
    ).toEqual({
      cryptoSource: 'wallet',
      walletKeys: [{ publicKey: EVM, chains: ['ethereum'], label: null }],
    })
  })

  it('guesses the source from the account’s institution', () => {
    expect(guessCryptoSource(' ledger ')).toMatchObject({
      cryptoKind: 'wallet',
      provider: 'Ledger',
    })
    expect(guessCryptoSource('Binance').cryptoKind).toBe('exchange')
    expect(guessCryptoSource(null)).toBe(EMPTY_CRYPTO_SOURCE)
  })

  it('says why a change of source was refused', () => {
    expect(
      sourceChangeRefusal({
        status: 409,
        apiMessage: 'Remove the holdings first',
      }),
    ).toMatch(/saisies à la main/)
    expect(sourceChangeRefusal({ status: 500, apiMessage: null })).toBeNull()
  })
})

describe('a saved key in words', () => {
  it('titles it and says what its last scan found', () => {
    expect(keyTitle(saved())).toBe('Bitcoin')
    expect(keyTitle(saved({ family: 'evm', label: 'Principal' }))).toBe(
      'Principal',
    )
    expect(keyScanText(saved())).toBeNull()
    expect(
      keyScanText(
        saved({ scans: [{ addressType: 'native_segwit', usedAddresses: 3 }] }),
      ),
    ).toEqual({ text: '3 adresses utilisées', warning: false })
    expect(
      keyScanText(
        saved({
          format: 'xpub',
          scans: [{ addressType: 'legacy', usedAddresses: 0 }],
        }),
      ),
    ).toEqual({
      text: 'Aucune adresse utilisée en Legacy (1…) : vérifiez le type',
      warning: true,
    })
  })

  it('never shows a key whole in a list', () => {
    expect(keySubtitle(saved())).toBe('zpubAAAA…AAAAAA · Native SegWit (bc1q…)')
    expect(
      keySubtitle(
        saved({
          family: 'evm',
          publicKey: EVM,
          chains: ['ethereum', 'base'],
          format: null,
          addressTypes: null,
        }),
      ),
    ).toBe('0x000000…000001 · Ethereum, Base')
  })

  it('numbers the keys of a summary only when there are several', () => {
    const key = { ...EMPTY_WALLET_KEY, publicKey: EVM }
    expect(keyRecapLabel(key, 0, 1)).toBe('Adresse EVM · Ethereum')
    expect(keyRecapLabel({ ...key, publicKey: ZPUB }, 1, 2)).toBe(
      '2. Clé Bitcoin',
    )
  })
})

describe('a wallet’s tokens', () => {
  it('checks a contract address as typed', () => {
    expect(contractError('')).toMatch(/Collez/)
    expect(contractError('0x12')).toMatch(/40 caractères/)
    expect(contractError(` ${EVM} `)).toBeNull()
  })

  it('says a token’s chain and contract, and that it has no price', () => {
    expect(
      tokenDetails({ chain: 'arbitrum', contract: EVM, priced: false }),
    ).toBe('Arbitrum · 0x000000…000001 · sans cours')
    expect(tokenDetails({ chain: null, contract: null, priced: true })).toBe('')
  })

  it('translates the API’s refusals', () => {
    expect(tokenRefusal({ status: 409, apiMessage: null })).toBe(
      'Ce jeton est déjà suivi',
    )
    expect(
      tokenRefusal({ status: 400, apiMessage: 'Native coins are always read' }),
    ).toMatch(/déjà suivis/)
    expect(tokenRefusal({ status: 400, apiMessage: 'unknown' })).toMatch(
      /introuvable/,
    )
    expect(tokenRefusal({ status: 500, apiMessage: null })).toBeNull()
    expect(tokenRefusal(null)).toBeNull()
  })
})
