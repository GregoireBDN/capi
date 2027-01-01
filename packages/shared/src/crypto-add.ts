/**
 * « Ajouter des cryptos » (#1954): one journey for the web and the phone, in
 * the first steps and on the Crypto page. First « Elles sont où ? », a
 * platform or a wallet, then its list, like the banks' (the owner,
 * 2027-01-01); then a platform's file, step by step, a wallet's public
 * address, or coins typed; then what is there, and another one again. Pure:
 * the screens one went through, each app draws them and writes.
 */

import { guideLength, guidePath } from './bank-guides'
import type { GuidePlace } from './bank-guides'
import type {
  AddressFamily,
  CryptoPlace,
  CryptoPlaceKind,
} from './crypto-places'
import { addressGuide, CRYPTO_PLACES, cryptoPlaceNamed } from './crypto-places'
import type {
  CryptoAccountSource,
  CryptoExchangeProvider,
} from './crypto-sources'

/** A coin chosen in a search. */
export interface CryptoCoin {
  id: string
  symbol: string
  name: string
}

/** The coins offered before anything is typed. */
export const COMMON_COINS: readonly CryptoCoin[] = [
  { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin' },
  { id: 'ethereum', symbol: 'ETH', name: 'Ethereum' },
  { id: 'solana', symbol: 'SOL', name: 'Solana' },
  { id: 'ripple', symbol: 'XRP', name: 'XRP' },
  { id: 'binancecoin', symbol: 'BNB', name: 'BNB' },
]

export type CryptoAddScreen =
  /** « Elles sont où ? »: a platform, a wallet, or typed. */
  | { at: 'where' }
  /** « Ta plateforme ? », « Ton wallet ? »: one a line. */
  | { at: 'places'; kind: CryptoPlaceKind }
  /** Several accounts of that place: which one. */
  | { at: 'which' }
  /** A platform's ways: its site, its app, its file, by hand. */
  | { at: 'ways' }
  /** One drawn screen to its file; the last is Capi's own. */
  | { at: 'guide'; on: GuidePlace; step: number }
  /** « Capi a lu » a file, before anything is written. */
  | { at: 'read' }
  /** A wallet: Bitcoin or Ethereum. */
  | { at: 'family' }
  /** One drawn screen to its address. */
  | { at: 'address'; family: AddressFamily; step: number }
  | { at: 'paste'; family: AddressFamily }
  /** « Capi a lu » a wallet, followed from now on. */
  | { at: 'wallet' }
  /** Coins typed by hand, one after the other. */
  | { at: 'list' }
  | { at: 'amount'; coin: CryptoCoin }
  /** What is there, all places together. */
  | { at: 'end' }

/** An account as the journey needs it. */
export interface CryptoAddAccount {
  id: string
  name: string
  institution: string | null
  source: CryptoAccountSource | null
  provider: CryptoExchangeProvider | null
}

/** One screen, for which place, into which account. */
export interface CryptoAddStep {
  screen: CryptoAddScreen
  /** Where the coins are; null until it is chosen, and for coins typed alone. */
  place: CryptoPlace | null
  /** The account they go to; null while it is not made. */
  accountId: string | null
}

/** The screens gone through; the last one is shown. */
export type CryptoAdd = readonly CryptoAddStep[]

export const CRYPTO_ADD_START: CryptoAdd = [
  { screen: { at: 'where' }, place: null, accountId: null },
]

export type CryptoAddAction =
  /** A place chosen, null for « Taper mes cryptos ». */
  | {
      do: 'pick'
      place: CryptoPlace | null
      accounts: readonly CryptoAddAccount[]
    }
  /** One of its accounts, null for a new one. */
  | { do: 'account'; id: string | null }
  | { do: 'go'; to: CryptoAddScreen }
  /** Coins of a place typed by hand: in an account of its own. */
  | { do: 'type'; accounts: readonly CryptoAddAccount[] }
  /** The drawn screen after this one. */
  | { do: 'next' }
  /** The account was made, null once it is taken away again. */
  | { do: 'made'; id: string | null }
  /** Something is written: no way back to before it. */
  | { do: 'landed'; on: CryptoAddScreen }
  | { do: 'back' }
  | { do: 'elsewhere' }

/** The screen shown, its place and its account. */
export const cryptoAddStep = (state: CryptoAdd): CryptoAddStep =>
  state[state.length - 1] ?? CRYPTO_ADD_START[0]

/** The name coins typed alone go under. */
export const TYPED_ACCOUNT_NAME = 'Crypto'

/** How its account's coins come: read from a file, a chain, or typed. */
function sourceOf(place: CryptoPlace | null): CryptoAccountSource {
  if (place?.kind === 'wallet' && place.reads) return 'wallet'
  return place?.provider ? 'exchange' : 'manual'
}

const isAt = (account: CryptoAddAccount, place: CryptoPlace) =>
  (place.provider !== undefined && account.provider === place.provider) ||
  [account.institution, account.name].some(
    (name) => cryptoPlaceNamed(name)?.id === place.id || name === place.name,
  )

/** The accounts of a place whose coins come that way. */
export function accountsOfPlace(
  place: CryptoPlace | null,
  accounts: readonly CryptoAddAccount[],
  source: CryptoAccountSource = sourceOf(place),
): CryptoAddAccount[] {
  return accounts.filter(
    (account) =>
      (account.source ?? 'manual') === source &&
      (place
        ? isAt(account, place)
        : // Typed alone: an account that names no place.
          account.institution === null),
  )
}

/** The places that already hold something, ticked in their list. */
export function placesAdded(
  accounts: readonly CryptoAddAccount[],
): ReadonlySet<string> {
  return new Set(
    CRYPTO_PLACES.filter((place) =>
      accounts.some((account) => isAt(account, place)),
    ).map(({ id }) => id),
  )
}

/** The platform whose statements that account takes; null when it takes none. */
export const statementPlace = (
  account: CryptoAddAccount,
): CryptoPlace | null =>
  account.source === 'exchange'
    ? (CRYPTO_PLACES.find(
        (place) => place.provider !== undefined && isAt(account, place),
      ) ?? null)
    : null

/** Opened from an account's own page: its platform's ways, at once. */
export function cryptoAddInto(
  account: CryptoAddAccount | undefined,
): CryptoAdd {
  const place = account && statementPlace(account)
  if (!place) return CRYPTO_ADD_START
  return [...CRYPTO_ADD_START, enter(place, [account])]
}

/** The first screen of a place, once its account is known. */
function firstOf(place: CryptoPlace | null): CryptoAddScreen {
  if (place?.provider) return { at: 'ways' }
  return place?.reads ? { at: 'family' } : { at: 'list' }
}

/** The steps to an address, or the field at once when none are drawn. */
export const addressScreen = (
  place: CryptoPlace | null,
  family: AddressFamily,
): CryptoAddScreen =>
  place && addressGuide(place, family)
    ? { at: 'address', family, step: 0 }
    : { at: 'paste', family }

/** A place whose coins are typed, though Capi could read them. */
const typedAt = ({
  provider: _provider,
  guide: _guide,
  reads: _reads,
  ...place
}: CryptoPlace): CryptoPlace => place

/** Into the one account a place has; asked which from two. */
function enter(
  place: CryptoPlace | null,
  found: readonly CryptoAddAccount[],
): CryptoAddStep {
  return found.length > 1
    ? { screen: { at: 'which' }, place, accountId: null }
    : { screen: firstOf(place), place, accountId: found.at(0)?.id ?? null }
}

/** The screen after a drawn one; null on a guide's last. */
function nextScreen({ screen, place }: CryptoAddStep): CryptoAddScreen | null {
  if (screen.at === 'guide' && place?.guide) {
    const last = guideLength(guidePath(place.guide, screen.on)) - 1
    return screen.step < last ? { ...screen, step: screen.step + 1 } : null
  }
  if (screen.at !== 'address' || !place) return null
  const steps = addressGuide(place, screen.family)?.paths[0].steps.length ?? 0
  return screen.step + 1 < steps
    ? { ...screen, step: screen.step + 1 }
    : { at: 'paste', family: screen.family }
}

/** Whether the drawn screen shown is its guide's last, Capi's own. */
export const atGuideEnd = (step: CryptoAddStep): boolean =>
  step.screen.at === 'guide' && nextScreen(step) === null

/** Before any place is chosen: no account is theirs. */
const CHOOSING: ReadonlySet<CryptoAddScreen['at']> = new Set([
  'where',
  'places',
])

export function cryptoAdd(
  state: CryptoAdd,
  action: CryptoAddAction,
): CryptoAdd {
  const shown = cryptoAddStep(state)
  const go = (to: CryptoAddScreen | null) =>
    to ? [...state, { ...shown, screen: to }] : state
  switch (action.do) {
    case 'pick': {
      const { place, accounts } = action
      return [...state, enter(place, accountsOfPlace(place, accounts))]
    }
    case 'type': {
      const place = shown.place && typedAt(shown.place)
      return [...state, enter(place, accountsOfPlace(place, action.accounts))]
    }
    case 'account':
      return [
        ...state,
        { ...shown, screen: firstOf(shown.place), accountId: action.id },
      ]
    case 'made':
      // Kept on the way back too: a second try goes to the same account.
      return state.map((step) =>
        step.place === shown.place && !CHOOSING.has(step.screen.at)
          ? { ...step, accountId: action.id }
          : step,
      )
    case 'go':
      return go(action.to)
    case 'next':
      return go(nextScreen(shown))
    case 'landed':
      return [CRYPTO_ADD_START[0], { ...shown, screen: action.on }]
    case 'back':
      return state.length > 1 ? state.slice(0, -1) : state
    case 'elsewhere':
      return CRYPTO_ADD_START
  }
}
