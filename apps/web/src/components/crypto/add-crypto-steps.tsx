import {
  Building2Icon,
  ChevronRightIcon,
  CoinsIcon,
  FileUpIcon,
  HashIcon,
  KeyRoundIcon,
  LandmarkIcon,
  PencilIcon,
  PencilLineIcon,
  SlidersHorizontalIcon,
  WalletIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { CryptoExchangeProvider } from '#/api/types.gen'

/*
 * « Ajouter » of the Crypto section (#295): one flow in three steps, one
 * decision per screen (the owner's stepped entry). 1. where the cryptos come
 * from; 2. the source's own step: the platform then its export, the wallet
 * then its public keys, or the asset then the quantity; 3. the summary and
 * one button. Replaces the three modes of `HoldingEditor`.
 */

export type Source = 'exchange' | 'wallet' | 'manual'

export type Screen =
  | 'source'
  | 'exchange-provider'
  | 'exchange-file'
  | 'exchange-summary'
  | 'wallet-provider'
  | 'wallet-keys'
  | 'wallet-summary'
  | 'manual-asset'
  | 'manual-amount'
  | 'manual-summary'

/** The source's first screen. */
export const FIRST: Record<Source, Screen> = {
  exchange: 'exchange-provider',
  wallet: 'wallet-provider',
  manual: 'manual-asset',
}

export function stepOf(screen: Screen): number {
  if (screen === 'source') return 1
  if (screen.endsWith('-summary')) return 4
  // Which platform, wallet or asset, then its export, keys or quantity.
  return screen === 'exchange-file' ||
    screen === 'wallet-keys' ||
    screen === 'manual-amount'
    ? 3
    : 2
}

/** The 2nd and 3rd steps' names and icons, after the source chosen. */
export function routeSteps(
  screen: Screen,
): [{ label: string; icon: ReactNode }, { label: string; icon: ReactNode }] {
  if (screen.startsWith('exchange'))
    return [
      { label: 'Plateforme', icon: <LandmarkIcon aria-hidden /> },
      { label: 'Export', icon: <FileUpIcon aria-hidden /> },
    ]
  if (screen.startsWith('wallet'))
    return [
      { label: 'Wallet', icon: <WalletIcon aria-hidden /> },
      { label: 'Clés', icon: <KeyRoundIcon aria-hidden /> },
    ]
  if (screen.startsWith('manual'))
    return [
      { label: 'Actif', icon: <CoinsIcon aria-hidden /> },
      { label: 'Quantité', icon: <HashIcon aria-hidden /> },
    ]
  return [
    { label: 'Choix', icon: <PencilIcon aria-hidden /> },
    { label: 'Détails', icon: <SlidersHorizontalIcon aria-hidden /> },
  ]
}

export const BACK: Record<Exclude<Screen, 'source'>, Screen> = {
  'exchange-provider': 'source',
  'exchange-file': 'exchange-provider',
  'exchange-summary': 'exchange-file',
  'wallet-provider': 'source',
  'wallet-keys': 'wallet-provider',
  'wallet-summary': 'wallet-keys',
  'manual-asset': 'source',
  'manual-amount': 'manual-asset',
  'manual-summary': 'manual-amount',
}

/** One colour per source, on its choice and in its summary (#1282). */
export const SOURCE_COLORS: Record<Source, string> = {
  exchange: 'var(--chart-7)',
  wallet: 'var(--chart-1)',
  manual: 'var(--chart-4)',
}

export const SOURCES: {
  value: Source
  label: string
  description: string
  icon: ReactNode
  color: string
}[] = [
  {
    value: 'exchange',
    label: 'Une plateforme',
    description: 'Binance, Coinbase…',
    icon: <Building2Icon />,
    color: SOURCE_COLORS.exchange,
  },
  {
    value: 'wallet',
    label: 'Un wallet',
    description: 'Ledger, MetaMask…',
    icon: <WalletIcon />,
    color: SOURCE_COLORS.wallet,
  },
  {
    value: 'manual',
    label: 'Saisie manuelle',
    description: 'Un actif et sa quantité',
    icon: <PencilLineIcon />,
    color: SOURCE_COLORS.manual,
  },
]

/** Platforms whose « Transactions » export the app reads (#128). */
export const IMPORTABLE: readonly CryptoExchangeProvider[] = [
  'binance',
  'coinbase',
]

/** Name of a manual account set up without one. */
export const DEFAULT_MANUAL_NAME = 'Crypto'
/** « Où ? »: a new manual account. */
export const NEW_ACCOUNT = 'new'
export const NAME_MAX = 100

/** Where the exchange's export goes: an account already followed, or a new one. */
export type ExchangeTarget =
  | { kind: 'existing'; accountId: string; name: string }
  | { kind: 'new'; provider: CryptoExchangeProvider }

export const importPlural = (count: number) =>
  `${count.toLocaleString('fr-FR')} ${count > 1 ? 'lignes' : 'ligne'}`

/** « Suivant » of a step: the bar's › once a choice is made. */
export const NEXT_LABEL = (
  <>
    Suivant
    <ChevronRightIcon aria-hidden />
  </>
)

/**
 * The 3rd step's screen when its choice is already made (a step back from
 * it): a tap on its icon goes forward to it again.
 */
export function entryScreenOf(
  routeScreen: Screen,
  made: { exchange: boolean; wallet: boolean; asset: boolean },
): Screen | null {
  if (routeScreen.startsWith('exchange')) {
    return made.exchange ? 'exchange-file' : null
  }
  if (routeScreen.startsWith('wallet')) {
    return made.wallet ? 'wallet-keys' : null
  }
  return routeScreen.startsWith('manual') && made.asset ? 'manual-amount' : null
}
