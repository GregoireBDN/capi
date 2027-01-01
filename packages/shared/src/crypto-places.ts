/*
 * « Elles sont où ? » (#1954): the platforms and the wallets one may hold
 * coins in, for the web and the phone. A platform whose export Capi reads carries its provider and the
 * guide to its file; a wallet, what it can be followed by; any other one is
 * there by name, its coins typed by hand. Static: nothing here is fetched.
 *
 * A new platform is one line here, its logo in both apps' `crypto-places/`
 * folders, and its guide in `crypto-guides/` once its export is read.
 */

import { guidePlaceWords } from './bank-guides'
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
  /** Shown in its logo's place while Capi carries no logo of it. */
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
}

const BOTH: readonly AddressFamily[] = ['bitcoin', 'evm']

const PLATFORMS: readonly CryptoPlace[] = [
  {
    ...lookOf(BINANCE, 'binance'),
    provider: 'binance',
    guide: BINANCE,
  },
  {
    ...lookOf(COINBASE, 'coinbase'),
    provider: 'coinbase',
    guide: COINBASE,
  },
  {
    ...lookOf(KRAKEN, 'kraken'),
    provider: 'kraken',
    guide: KRAKEN,
  },
  {
    ...lookOf(BITPANDA),
    color: '#1b8a5a',
    provider: 'bitpanda',
    guide: BITPANDA,
  },
  {
    ...lookOf(CRYPTO_COM, 'crypto-com'),
    provider: 'crypto_com',
    guide: CRYPTO_COM,
  },
  {
    ...lookOf(BITSTAMP, 'bitstamp'),
    provider: 'bitstamp',
    guide: BITSTAMP,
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
  },
  {
    ...lookOf(METAMASK_ADDRESSES, 'metamask'),
    kind: 'wallet',
    reads: ['evm'],
    addresses: METAMASK_ADDRESSES,
  },
  {
    ...lookOf(TREZOR_ADDRESSES, 'trezor'),
    kind: 'wallet',
    reads: BOTH,
    addresses: TREZOR_ADDRESSES,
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

/** Platforms then wallets, those Capi reads or guides to first. */
export const CRYPTO_PLACES: readonly CryptoPlace[] = [...PLATFORMS, ...WALLETS]

/** « Elles sont où ? »: one of the two, then its own list. */
export const CRYPTO_PLACE_KINDS: Readonly<
  Record<
    CryptoPlaceKind,
    { way: string; title: string; search: string; other: string }
  >
> = {
  platform: {
    way: 'Une plateforme',
    title: 'Ta plateforme\u00a0?',
    search: 'Rechercher une plateforme',
    other: 'Autre plateforme',
  },
  wallet: {
    way: 'Un wallet',
    title: 'Ton wallet\u00a0?',
    search: 'Rechercher un wallet',
    other: 'Autre wallet',
  },
}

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

/**
 * A list's places; those whose name, or another of its words, holds what was
 * typed, the other list's after them: a wallet looked for among the
 * platforms is found all the same.
 */
export function searchCryptoPlaces(
  typed: string,
  kind: CryptoPlaceKind,
): readonly CryptoPlace[] {
  const query = plain(typed)
  const own = CRYPTO_PLACES.filter((place) => place.kind === kind)
  if (!query) return own
  const others = CRYPTO_PLACES.filter((place) => place.kind !== kind)
  return [...own, ...others].filter(({ name, aliases = [] }) =>
    [name, ...aliases].some((word) => plain(word).includes(query)),
  )
}

/** Under its name, as under a bank's: where its statement is, what is read. */
export function cryptoPlaceWords({ kind, guide, reads }: CryptoPlace): string {
  if (kind === 'wallet' && reads)
    return reads.map((family) => ADDRESS_FAMILY_WORDS[family].name).join(', ')
  return guide ? guidePlaceWords(guide) : 'À la main'
}

/** The place an account's name is the one of (« Ledger »), or null. */
export function cryptoPlaceNamed(
  name: string | null | undefined,
): CryptoPlace | null {
  const wanted = plain(name ?? '')
  return CRYPTO_PLACES.find((place) => plain(place.name) === wanted) ?? null
}

/**
 * A place typed by its name when the list has none: a platform's coins are
 * typed, a wallet is followed by its address like any other.
 */
export function typedPlace(name: string, kind: CryptoPlaceKind): CryptoPlace {
  const place = platform(name.trim(), '#4a5568')
  return kind === 'wallet' ? { ...place, ...reading(BOTH) } : place
}

/** « Autre plateforme »: coins typed alone; « Autre wallet »: an address. */
export const otherPlace = (kind: CryptoPlaceKind): CryptoPlace | null =>
  kind === 'wallet' ? typedPlace('Wallet', kind) : null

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
