/*
 * « Elles sont où ? » (#1954, the owner's « Les logos d'abord », 2027-01-01):
 * the platforms and the wallets one may hold coins in, for the web and the
 * phone. A platform whose export Capi reads carries its provider and the
 * guide to its file; a wallet, what it can be followed by; any other one is
 * there by name, its coins typed by hand. Static: nothing here is fetched.
 *
 * A new platform is one line here, its logo in both apps' `crypto-places/`
 * folders, and its guide in `crypto-guides/` once its export is read.
 */

import type { BankGuide } from './bank-guides'
import {
  BINANCE,
  BITPANDA,
  BITSTAMP,
  COINBASE,
  CRYPTO_COM,
  KRAKEN,
  LEDGER,
} from './crypto-guides/statements'
import {
  LEDGER_ADDRESSES,
  METAMASK_ADDRESSES,
  TREZOR_ADDRESSES,
} from './crypto-guides/wallets'
import type { AddressFamily, AddressGuide } from './crypto-guides/wallets'
import type { CryptoExchangeProvider } from './crypto-sources'

export type { AddressFamily, AddressGuide } from './crypto-guides/wallets'

/** The logos both apps carry, by file name; `SOURCES.md` beside them. */
export const CRYPTO_PLACE_LOGOS = [
  'binance',
  'bitbox',
  'bitget',
  'bitstamp',
  'bybit',
  'coinbase',
  'crypto-com',
  'exodus',
  'gate-io',
  'gemini',
  'kraken',
  'kucoin',
  'ledger',
  'metamask',
  'okx',
  'phantom',
  'rabby',
  'rainbow',
  'safe',
  'swissborg',
  'trezor',
  'trust',
  'zengo',
] as const
export type CryptoPlaceLogo = (typeof CRYPTO_PLACE_LOGOS)[number]

export type CryptoPlaceKind = 'platform' | 'wallet'

export interface CryptoPlace {
  id: string
  name: string
  kind: CryptoPlaceKind
  /** Shown on its tile while Capi carries no logo of it. */
  initials: string
  color: string
  logo?: CryptoPlaceLogo
  /** Other words it is searched by, in plain lower case. */
  aliases?: readonly string[]
  /** A platform whose export Capi reads: what its account is made as. */
  provider?: Exclude<CryptoExchangeProvider, 'other'>
  /** The steps to its file: a platform's export, a wallet's history. */
  guide?: BankGuide
  /** What a wallet can be followed by, its first coin first. */
  reads?: readonly AddressFamily[]
  /** The steps to its addresses; without, the words say it alone. */
  addresses?: AddressGuide
  /** Shown before « Tout voir ». */
  first?: true
}

const BOTH: readonly AddressFamily[] = ['bitcoin', 'evm']

const PLATFORMS: readonly CryptoPlace[] = [
  {
    ...lookOf(BINANCE, 'binance'),
    provider: 'binance',
    guide: BINANCE,
    first: true,
  },
  {
    ...lookOf(COINBASE, 'coinbase'),
    provider: 'coinbase',
    guide: COINBASE,
    first: true,
  },
  {
    ...lookOf(KRAKEN, 'kraken'),
    provider: 'kraken',
    guide: KRAKEN,
    first: true,
  },
  {
    ...lookOf(BITPANDA),
    color: '#1b8a5a',
    provider: 'bitpanda',
    guide: BITPANDA,
    first: true,
  },
  {
    ...lookOf(CRYPTO_COM, 'crypto-com'),
    provider: 'crypto_com',
    guide: CRYPTO_COM,
    first: true,
  },
  {
    ...lookOf(BITSTAMP, 'bitstamp'),
    provider: 'bitstamp',
    guide: BITSTAMP,
    first: true,
  },
  platform('Bitget', '#0e7c86', 'bitget'),
  platform('Bitstack', '#d9480f'),
  platform('Bitvavo', '#1b4fd1'),
  platform('Bybit', '#1c1d1f', 'bybit'),
  platform('Coinhouse', '#0b3a75'),
  platform('eToro', '#2f8f2f'),
  { ...platform('Gate', '#2354e6', 'gate-io'), aliases: ['gate io'] },
  platform('Gemini', '#0e7c86', 'gemini'),
  platform('KuCoin', '#1f8f77', 'kucoin'),
  platform('Nexo', '#1d4bbf'),
  { ...platform('OKX', '#1c1d1f', 'okx'), aliases: ['okex'] },
  platform('Revolut', '#1c1d1f'),
  platform('SwissBorg', '#0b8f6a', 'swissborg'),
  platform('Trade Republic', '#1c1d1f'),
]

const WALLETS: readonly CryptoPlace[] = [
  {
    ...lookOf(LEDGER, 'ledger'),
    kind: 'wallet',
    guide: LEDGER,
    reads: BOTH,
    addresses: LEDGER_ADDRESSES,
    first: true,
  },
  {
    ...lookOf(METAMASK_ADDRESSES, 'metamask'),
    kind: 'wallet',
    reads: ['evm'],
    addresses: METAMASK_ADDRESSES,
    first: true,
  },
  {
    ...lookOf(TREZOR_ADDRESSES, 'trezor'),
    kind: 'wallet',
    reads: BOTH,
    addresses: TREZOR_ADDRESSES,
    first: true,
  },
  { ...platform('BitBox', '#3a3a3a', 'bitbox'), ...reading(BOTH) },
  { ...platform('BlueWallet', '#1d5fbf'), ...reading(['bitcoin']) },
  { ...platform('Electrum', '#1b5e8a'), ...reading(['bitcoin']) },
  { ...platform('Exodus', '#5b45e0', 'exodus'), ...reading(BOTH) },
  {
    ...platform('Phantom', '#6a55c8', 'phantom'),
    ...reading(['evm', 'bitcoin']),
  },
  { ...platform('Rabby', '#5a6be0', 'rabby'), ...reading(['evm']) },
  { ...platform('Rainbow', '#14366e', 'rainbow'), ...reading(['evm']) },
  { ...platform('Safe', '#0b8f5a', 'safe'), ...reading(['evm']) },
  { ...platform('Sparrow', '#4a5568'), ...reading(['bitcoin']) },
  { ...platform('Tangem', '#1c1d1f'), ...reading(BOTH) },
  { ...platform('Trust Wallet', '#0500ff', 'trust'), ...reading(BOTH) },
  { ...platform('Zengo', '#b5651d', 'zengo'), ...reading(BOTH) },
]

/** Platforms then wallets, those shown first before the alphabet's. */
export const CRYPTO_PLACES: readonly CryptoPlace[] = [...PLATFORMS, ...WALLETS]

/** Under each title of « Elles sont où ? ». */
export const CRYPTO_PLACE_GROUPS: readonly {
  kind: CryptoPlaceKind
  title: string
}[] = [
  { kind: 'platform', title: 'Plateformes' },
  { kind: 'wallet', title: 'Wallets' },
]

function lookOf(
  guide: Pick<BankGuide, 'id' | 'name' | 'initials' | 'color' | 'aliases'>,
  logo?: CryptoPlaceLogo,
): CryptoPlace {
  const { id, name, initials, color, aliases } = guide
  return { id, name, kind: 'platform', initials, color, aliases, logo }
}

/** « Trade Republic » → « TR », « Bitvavo » → « B ». */
function initialsOf(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('')
}

function platform(
  name: string,
  color: string,
  logo?: CryptoPlaceLogo,
): CryptoPlace {
  return {
    id: plain(name).replaceAll(' ', '-'),
    name,
    kind: 'platform',
    initials: initialsOf(name),
    color,
    logo,
  }
}

/** A wallet whose addresses of these families Capi reads. */
function reading(
  reads: readonly AddressFamily[],
): Pick<CryptoPlace, 'kind' | 'reads'> {
  return { kind: 'wallet', reads }
}

function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** The places whose name, or another of its words, holds what was typed. */
export function searchCryptoPlaces(typed: string): readonly CryptoPlace[] {
  const query = plain(typed)
  if (!query) return CRYPTO_PLACES
  return CRYPTO_PLACES.filter(({ name, aliases = [] }) =>
    [name, ...aliases].some((word) => plain(word).includes(query)),
  )
}

/** The place an account's name is the one of (« Ledger »), or null. */
export function cryptoPlaceNamed(
  name: string | null | undefined,
): CryptoPlace | null {
  const wanted = plain(name ?? '')
  return CRYPTO_PLACES.find((place) => plain(place.name) === wanted) ?? null
}

/** A place typed by its name when the list has none: its coins are typed. */
export function typedPlace(name: string): CryptoPlace {
  return platform(name.trim(), '#4a5568')
}

/**
 * The guide to a wallet's address, with that one path; null when no steps
 * are drawn, and the words say it alone.
 */
export function addressGuide(
  place: CryptoPlace,
  family: AddressFamily,
): BankGuide | null {
  const path = place.addresses?.addresses[family]
  if (!place.addresses || !path) return null
  const { addresses: _paths, ...look } = place.addresses
  return { ...look, paths: [path] }
}

/** What an address is for, as the wallet names it. */
export const ADDRESS_FAMILY_WORDS: Record<
  AddressFamily,
  { name: string; symbol: string; looks: string }
> = {
  bitcoin: { name: 'Bitcoin', symbol: 'BTC', looks: 'xpub… ou bc1…' },
  evm: { name: 'Ethereum', symbol: 'ETH', looks: '0x…' },
}
