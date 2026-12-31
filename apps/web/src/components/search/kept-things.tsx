import type { ReactNode } from 'react'
import { linkOptions } from '@tanstack/react-router'
import {
  ArrowDownLeftIcon,
  CarIcon,
  CoinsIcon,
  FileTextIcon,
  LandmarkIcon,
  ReceiptTextIcon,
  ShoppingCartIcon,
  TrendingUpIcon,
  WalletIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { IconDisc } from '@capi/ui'
import { ROUTES } from '#/lib/routes'
import type { NamedThing } from './entries'

interface KeptKind {
  icon: LucideIcon
  /** Without one of its own, it opens what the answer's title opens. */
  target?: (id: string) => NamedThing['target']
}

/** What Capi keeps beside the money (#1713), as an answer names it. */
const KEPT: Partial<Record<string, KeptKind>> = {
  payslip: {
    icon: WalletIcon,
    target: (payslip) =>
      linkOptions({ to: ROUTES.salary, search: { payslip } }),
  },
  document: {
    icon: FileTextIcon,
    target: (document) =>
      linkOptions({ to: ROUTES.documents, search: { document } }),
  },
  trip: { icon: CarIcon },
  car: { icon: CarIcon },
  dividend: { icon: CoinsIcon },
}

const markOf = (Icon: LucideIcon, color: string): ReactNode => (
  <IconDisc size="lg" color={color} tone="tint">
    <Icon />
  </IconDisc>
)

/** The end of the month has no page (#1551): a mark for each of its lines. */
const FORECAST: Partial<Record<string, LucideIcon>> = {
  now: LandmarkIcon,
  debits: ReceiptTextIcon,
  credits: ArrowDownLeftIcon,
  daily: ShoppingCartIcon,
}

/** A payslip, a paper, a trip, a car or a dividend, in the answer's colour. */
export function keptThing(
  { kind, id }: { kind: string; id: string },
  color: string,
): NamedThing | undefined {
  const kept: KeptKind | undefined =
    kind === 'forecast' ? { icon: FORECAST[id] ?? TrendingUpIcon } : KEPT[kind]
  return (
    kept && { mark: markOf(kept.icon, color), color, target: kept.target?.(id) }
  )
}
