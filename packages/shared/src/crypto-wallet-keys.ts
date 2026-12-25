/**
 * A wallet's public keys and a crypto account's source as they are typed,
 * for the web and the phone: what is missing, what is sent, a key's few
 * words, what its last scan found, why a token was refused.
 */
import {
  BITCOIN_ADDRESS_TYPE_LABELS,
  CRYPTO_CHAIN_LABELS,
  exchangeProviderOf,
  maskPublicKey,
  publicKeyFormat,
  walletKeyTypeLabel,
} from './crypto-sources'
import type {
  ApiRefusal,
  BitcoinAddressType,
  CryptoChain,
  CryptoExchangeProvider,
  WalletKeyAddressTypeChoice,
  WalletKeyFormat,
} from './crypto-sources'

const LABEL_MAX = 100
const NAME_MAX = 100
/** Keys typed when a wallet is set up (more can be added from its page). */
export const WALLET_KEYS_MAX = 20

/** A public key being typed, with the chains to read it on. */
export interface WalletKeyValues {
  publicKey: string
  /** EVM chains ticked (a Bitcoin key is read on Bitcoin only). */
  chains: CryptoChain[]
  label: string
  /** Address type of an `xpub` (Ledger exports `xpub` for every account). */
  addressType: WalletKeyAddressTypeChoice
}

export interface WalletKeyErrors {
  publicKey?: string
  chains?: string
  label?: string
}

export const EMPTY_WALLET_KEY: WalletKeyValues = {
  publicKey: '',
  chains: ['ethereum'],
  label: '',
  addressType: 'native_segwit',
}

export function validateWalletKey(values: WalletKeyValues): WalletKeyErrors {
  const errors: WalletKeyErrors = {}
  const format = publicKeyFormat(values.publicKey)
  if (format.error) errors.publicKey = format.error
  else if (format.family === 'evm' && values.chains.length === 0)
    errors.chains = 'Choisissez au moins un réseau'
  if (values.label.trim().length > LABEL_MAX)
    errors.label = '100 caractères maximum'
  return errors
}

/** The key as sent to the API (validated again there, checksum included). */
export function walletKeyBody(values: WalletKeyValues) {
  const publicKey = values.publicKey.trim()
  const format = publicKeyFormat(publicKey)
  return {
    publicKey,
    chains: format.family === 'evm' ? values.chains : ['bitcoin' as const],
    label: values.label.trim() || null,
    ...(format.kind === 'xpub' && { addressType: values.addressType }),
  }
}

/** What a recognized Bitcoin key reads, said under the field; null else. */
export function bitcoinKeyWords(publicKey: string): string | null {
  const format = publicKeyFormat(publicKey)
  if (format.family !== 'bitcoin' || format.kind === 'xpub') return null
  if (format.kind === 'address')
    return `Adresse Bitcoin · ${format.addressType ? BITCOIN_ADDRESS_TYPE_LABELS[format.addressType] : ''}. Seul le solde de cette adresse est lu : la xpub du compte suit aussi ses autres adresses (monnaie rendue).`
  return `Bitcoin · ${BITCOIN_ADDRESS_TYPE_LABELS[format.kind === 'ypub' ? 'nested_segwit' : 'native_segwit']}.`
}

/**
 * Where a crypto account's holdings come from: an exchange (its exports), a
 * self-custody wallet (its public key) or typed by hand.
 */
export type CryptoKind = 'exchange' | 'wallet' | 'manual'

/** "Autre…" in the provider list: the owner types the name. */
export const OTHER_PROVIDER = 'other'

/** Common providers, in the order of the list ("Autre…" comes last). */
export const CRYPTO_PROVIDERS: Record<
  Exclude<CryptoKind, 'manual'>,
  readonly string[]
> = {
  exchange: ['Binance', 'Coinbase', 'Kraken', 'Bitpanda'],
  wallet: ['Ledger', 'Trezor', 'MetaMask'],
}

/** The exchange or wallet a new crypto account is set up from. */
export interface CryptoSourceValues {
  cryptoKind: CryptoKind | ''
  /** A name from `CRYPTO_PROVIDERS`, `OTHER_PROVIDER` or '' (none yet). */
  provider: string
  /** Name typed after "Autre…", or where manual holdings are (optional). */
  otherProvider: string
  /**
   * Wallet source: the public keys to read it from (a Ledger often has a
   * Bitcoin xpub / zpub and an EVM address). Never empty.
   */
  walletKeys: WalletKeyValues[]
}

export interface CryptoSourceErrors {
  cryptoKind?: string
  provider?: string
  otherProvider?: string
  /** Per key, in the order of `walletKeys`; set only when one has errors. */
  walletKeys?: WalletKeyErrors[]
  /** A key the API refused (it does not say which one). */
  walletKeysError?: string
}

export const EMPTY_CRYPTO_SOURCE: CryptoSourceValues = {
  cryptoKind: '',
  provider: '',
  otherProvider: '',
  walletKeys: [EMPTY_WALLET_KEY],
}

/** The exchange or wallet chosen (or typed for manual holdings), or ''. */
export function cryptoProviderName(values: CryptoSourceValues): string {
  return values.provider === OTHER_PROVIDER || values.cryptoKind === 'manual'
    ? values.otherProvider.trim()
    : values.provider
}

/**
 * Source fields of the account to create (or of a manual account turned into
 * an exchange or a wallet): the source, the exchange provider and the wallet
 * keys.
 */
export function cryptoSourceBody(values: CryptoSourceValues): {
  cryptoSource: CryptoKind
  cryptoProvider?: CryptoExchangeProvider
  walletKeys?: ReturnType<typeof walletKeyBody>[]
} {
  if (values.cryptoKind === 'exchange')
    return {
      cryptoSource: 'exchange',
      cryptoProvider: exchangeProviderOf(cryptoProviderName(values)),
    }
  if (values.cryptoKind === 'wallet')
    return {
      cryptoSource: 'wallet',
      walletKeys: values.walletKeys.map(walletKeyBody),
    }
  return { cryptoSource: 'manual' }
}

/** Each key's faults, a key typed twice among them. */
function walletKeysErrors(keys: readonly WalletKeyValues[]) {
  const seen = new Set<string>()
  return keys.map((key) => {
    const keyError = validateWalletKey(key)
    const text = key.publicKey.trim().toLowerCase()
    if (!keyError.publicKey && seen.has(text))
      keyError.publicKey = 'Cette clé est déjà saisie ci-dessus'
    seen.add(text)
    return keyError
  })
}

/** The name's fault when a platform or a wallet is asked for. */
function providerErrors(values: CryptoSourceValues): CryptoSourceErrors {
  if (values.provider === '')
    return {
      provider:
        values.cryptoKind === 'exchange'
          ? 'Choisissez la plateforme'
          : 'Choisissez le wallet',
    }
  if (values.provider !== OTHER_PROVIDER) return {}
  const other = values.otherProvider.trim()
  if (other === '') return { otherProvider: 'Indiquez son nom' }
  return other.length > NAME_MAX
    ? { otherProvider: '100 caractères maximum' }
    : {}
}

export function validateCryptoSource(
  values: CryptoSourceValues,
  { withSource = false }: { withSource?: boolean } = {},
): CryptoSourceErrors {
  if (values.cryptoKind === '')
    return {
      cryptoKind: withSource
        ? 'Choisissez d’où viennent les avoirs'
        : 'Choisissez une plateforme ou un wallet',
    }
  if (values.cryptoKind === 'manual')
    return values.otherProvider.trim().length > NAME_MAX
      ? { otherProvider: '100 caractères maximum' }
      : {}
  const errors = providerErrors(values)
  if (withSource && values.cryptoKind === 'wallet') {
    const keyErrors = walletKeysErrors(values.walletKeys)
    if (keyErrors.some((keyError) => Object.keys(keyError).length > 0))
      errors.walletKeys = keyErrors
  }
  return errors
}

/** The source the account most likely is, from its institution ("Ledger"). */
export function guessCryptoSource(
  institution: string | null,
): CryptoSourceValues {
  const name = institution?.trim().toLowerCase() ?? ''
  for (const kind of ['wallet', 'exchange'] as const) {
    const provider = CRYPTO_PROVIDERS[kind].find(
      (candidate) => candidate.toLowerCase() === name,
    )
    if (provider) return { ...EMPTY_CRYPTO_SOURCE, cryptoKind: kind, provider }
  }
  return EMPTY_CRYPTO_SOURCE
}

/** A saved key, as far as its words need it. */
export interface SavedWalletKey {
  family: 'bitcoin' | 'evm'
  publicKey: string
  chains: readonly CryptoChain[]
  label: string | null
  format: WalletKeyFormat | null
  addressTypes: BitcoinAddressType[] | null
  detectingAddressType: boolean
  scans: readonly { addressType: BitcoinAddressType; usedAddresses: number }[]
}

/**
 * What the last complete scan of a Bitcoin key found (#268): « 3 adresses
 * utilisées », or a warning when an xpub found none in its type (Ledger Live
 * exports `xpub` for every account type, so it is often the wrong one).
 */
export function keyScanText(
  key: Pick<SavedWalletKey, 'family' | 'format' | 'scans'>,
): { text: string; warning: boolean } | null {
  if (key.family !== 'bitcoin' || key.scans.length === 0) return null
  const used = key.scans.reduce((n, scan) => n + scan.usedAddresses, 0)
  if (key.format === 'address') {
    return used > 0
      ? { text: 'Adresse utilisée', warning: false }
      : { text: 'Adresse jamais utilisée', warning: false }
  }
  if (used === 0) {
    const types = key.scans
      .map((scan) => BITCOIN_ADDRESS_TYPE_LABELS[scan.addressType])
      .join(' + ')
    return {
      text: `Aucune adresse utilisée en ${types} : vérifiez le type`,
      warning: true,
    }
  }
  return {
    text: used === 1 ? '1 adresse utilisée' : `${used} adresses utilisées`,
    warning: false,
  }
}

/** « Bitcoin », « Adresse EVM », or the key's own label. */
export function keyTitle(key: Pick<SavedWalletKey, 'label' | 'family'>) {
  return key.label ?? (key.family === 'bitcoin' ? 'Bitcoin' : 'Adresse EVM')
}

/** The chains a key is read on: « Ethereum, Arbitrum ». */
export function keyChains(key: Pick<SavedWalletKey, 'chains'>): string {
  return key.chains.map((chain) => CRYPTO_CHAIN_LABELS[chain]).join(', ')
}

/**
 * « zpub6rFR…GutZYs · 4 adresses utilisées »: what its last scan found, the
 * chains of an EVM address, else its address type (never « Bitcoin ·
 * Bitcoin »).
 */
export function keySubtitle(key: SavedWalletKey): string {
  const found =
    keyScanText(key)?.text ??
    (key.family === 'evm' ? keyChains(key) : walletKeyTypeLabel(key))
  return [maskPublicKey(key.publicKey), found].filter(Boolean).join(' · ')
}

/** « Clé Bitcoin », « Adresse EVM · Ethereum, Base ». */
export function keyRecapLabel(
  key: WalletKeyValues,
  index: number,
  count: number,
) {
  const format = publicKeyFormat(key.publicKey)
  const name =
    format.family === 'evm'
      ? `Adresse EVM · ${keyChains(key)}`
      : format.kind === 'address'
        ? 'Adresse Bitcoin'
        : 'Clé Bitcoin'
  return count > 1 ? `${index + 1}. ${name}` : name
}

export const CONTRACT_PATTERN = /^0x[0-9a-fA-F]{40}$/

/** `0xdAC17F…831ec7`. */
export function maskContract(contract: string): string {
  return `${contract.slice(0, 8)}…${contract.slice(-6)}`
}

/** What is wrong with a token's contract address as typed, or null. */
export function contractError(contract: string): string | null {
  const text = contract.trim()
  if (text === '') return 'Collez l’adresse du contrat du jeton.'
  return CONTRACT_PATTERN.test(text)
    ? null
    : 'Une adresse de contrat commence par 0x suivi de 40 caractères (0-9, a-f).'
}

const TOKEN_REFUSALS: readonly [RegExp, string][] = [
  [
    /^Native/,
    'BTC, ETH, BNB et POL sont toujours lus : inutile de les ajouter.',
  ],
  [
    /checksum/i,
    'Adresse mal recopiée (les majuscules ne correspondent pas) : vérifiez-la.',
  ],
  [
    /Not a contract address/i,
    'Une adresse de contrat commence par 0x suivi de 40 caractères (0-9, a-f).',
  ],
  [
    /No token contract/i,
    'Aucun jeton à cette adresse sur cette chaîne : vérifiez l’adresse et la chaîne.',
  ],
  [
    /disabled/i,
    'Cette chaîne n’est pas lue par ce serveur (synchronisation désactivée).',
  ],
]

/** Why the API refused a token, or null when it is about something else. */
export function tokenRefusal(refusal: ApiRefusal | null): string | null {
  if (!refusal) return null
  if (refusal.status === 409) return 'Ce jeton est déjà suivi.'
  if (refusal.status === 503)
    return 'La chaîne ne répond pas pour le moment : réessayez dans quelques minutes.'
  if (refusal.status !== 400) return null
  const message = refusal.apiMessage ?? ''
  return (
    TOKEN_REFUSALS.find(([pattern]) => pattern.test(message))?.[1] ??
    'Ce jeton n’existe sur aucune des chaînes EVM prises en charge.'
  )
}

/** Why a change of source was refused, or null. */
export function sourceChangeRefusal(refusal: ApiRefusal | null): string | null {
  if (refusal?.status !== 409) return null
  return /holdings/i.test(refusal.apiMessage ?? '')
    ? 'Supprimez d’abord les avoirs saisis à la main : ils seraient comptés deux fois.'
    : 'Ce compte n’est plus en saisie manuelle : rechargez la page.'
}

/** « Arbitrum · 0xdAC17F…831ec7 · sans cours », under a token's name. */
export function tokenDetails(token: {
  chain: CryptoChain | null
  contract: string | null
  priced: boolean
}): string {
  return [
    token.chain && CRYPTO_CHAIN_LABELS[token.chain],
    token.contract && maskContract(token.contract),
    !token.priced && 'sans cours',
  ]
    .filter(Boolean)
    .join(' · ')
}
