import type { ReactNode } from 'react'
import { linkOptions } from '@tanstack/react-router'
import {
  CarIcon,
  CoinsIcon,
  FileTextIcon,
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
  // The end of the month has no page (#1551).
  forecast: { icon: TrendingUpIcon },
}

const markOf = (Icon: LucideIcon, color: string): ReactNode => (
  <IconDisc size="lg" color={color} tone="tint">
    <Icon />
  </IconDisc>
)

/** A payslip, a paper, a trip, a car or a dividend, in the answer's colour. */
export function keptThing(
  { kind, id }: { kind: string; id: string },
  color: string,
): NamedThing | undefined {
  const kept = KEPT[kind]
  return (
    kept && { mark: markOf(kept.icon, color), color, target: kept.target?.(id) }
  )
}
