import {
  ArrowDownLeft,
  Car,
  Coins,
  FileText,
  Landmark,
  ReceiptText,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { Disc } from '#/ui/Disc'
import { DISC } from './entries'
import type { NamedThing } from './entries'

interface KeptKind {
  icon: LucideIcon
  /** Without one of its own, it opens what the answer's title opens. */
  href?: (id: string) => NamedThing['href']
}

/** What Capi keeps beside the money (#1713), as an answer names it. */
const KEPT: Partial<Record<string, KeptKind>> = {
  payslip: {
    icon: Wallet,
    href: (id) => ({ pathname: '/fiche', params: { id } }),
  },
  document: { icon: FileText, href: (id) => `/documents/${id}` },
  trip: { icon: Car },
  car: { icon: Car },
  dividend: { icon: Coins },
}

/** The end of the month has no page (#1551): a mark for each of its lines. */
const FORECAST: Partial<Record<string, LucideIcon>> = {
  now: Landmark,
  debits: ReceiptText,
  credits: ArrowDownLeft,
  daily: ShoppingCart,
}

/** A payslip, a paper, a trip, a car or a dividend, in the answer's colour. */
export function keptThing(
  { kind, id }: { kind: string; id: string },
  color: string,
): NamedThing | undefined {
  const kept: KeptKind | undefined =
    kind === 'forecast' ? { icon: FORECAST[id] ?? TrendingUp } : KEPT[kind]
  return (
    kept && {
      mark: <Disc icon={kept.icon} color={color} size={DISC} />,
      color,
      href: kept.href?.(id),
    }
  )
}

/** A month of someone's page is its fuel panel, over the page left. */
export function monthPanel(
  page: string,
  period: string | null,
): NamedThing['href'] {
  const contactId = page.match(/^\/owed\/([^/]+)$/)?.[1]
  return contactId && period
    ? { pathname: '/essence', params: { contactId, month: period } }
    : undefined
}
