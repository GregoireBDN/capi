import {
  Building2Icon,
  ChevronRightIcon,
  KeyRoundIcon,
  LandmarkIcon,
  PencilIcon,
  SlidersHorizontalIcon,
  WalletIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'

/* The steps of « Changer de source » (#1282): what it is linked to, by
 * colour and by name. « Ajouter des cryptos » has its own (`add/`, #1954). */

/** What an account typed by hand can be linked to. */
export type Source = 'exchange' | 'wallet'

/** One colour per source, on its choice and in its summary. */
export const SOURCE_COLORS: Record<Source, string> = {
  exchange: 'var(--chart-7)',
  wallet: 'var(--chart-1)',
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
]

interface StepName {
  label: string
  icon: ReactNode
}

/** The 2nd and 3rd steps' names and icons, after the source chosen. */
export function routeSteps(source: Source | null): [StepName, StepName] {
  if (source === 'exchange')
    return [
      { label: 'Plateforme', icon: <LandmarkIcon aria-hidden /> },
      { label: 'Détails', icon: <SlidersHorizontalIcon aria-hidden /> },
    ]
  if (source === 'wallet')
    return [
      { label: 'Wallet', icon: <WalletIcon aria-hidden /> },
      { label: 'Clés', icon: <KeyRoundIcon aria-hidden /> },
    ]
  return [
    { label: 'Choix', icon: <PencilIcon aria-hidden /> },
    { label: 'Détails', icon: <SlidersHorizontalIcon aria-hidden /> },
  ]
}

export const NAME_MAX = 100

/** « Suivant » of a step: the bar's › once a choice is made. */
export const NEXT_LABEL = (
  <>
    Suivant
    <ChevronRightIcon aria-hidden />
  </>
)
