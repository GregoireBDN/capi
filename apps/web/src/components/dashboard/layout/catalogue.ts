import type { LucideIcon } from 'lucide-react'
import {
  ArrowLeftRightIcon,
  CalendarClockIcon,
  ChartCandlestickIcon,
  InboxIcon,
  LandmarkIcon,
  PiggyBankIcon,
  ReceiptIcon,
  ShoppingCartIcon,
  TargetIcon,
  WalletIcon,
} from 'lucide-react'
import { ELEMENT_RULES } from '@capi/shared/dashboard'
import type { ElementRule } from '@capi/shared/dashboard'
import type { DashboardWidgetType } from '#/api/types.gen'

export interface ElementInfo extends ElementRule {
  type: DashboardWidgetType
  icon: LucideIcon
  /** The badge's tone (background and glyph). */
  tone: string
}

const LOOKS: Record<DashboardWidgetType, Pick<ElementInfo, 'icon' | 'tone'>> = {
  todo: {
    icon: InboxIcon,
    tone: 'bg-warning/20 text-warning-foreground dark:text-warning',
  },
  left_to_spend: { icon: TargetIcon, tone: 'bg-primary/10 text-primary' },
  tracked_budgets: {
    icon: ShoppingCartIcon,
    tone: 'bg-chart-2/15 text-chart-2',
  },
  month_flows: { icon: ReceiptIcon, tone: 'bg-chart-4/15 text-chart-4' },
  upcoming_debits: {
    icon: CalendarClockIcon,
    tone: 'bg-info/15 text-info-foreground dark:text-info',
  },
  forecast: { icon: CalendarClockIcon, tone: 'bg-muted text-muted-foreground' },
  balances: { icon: WalletIcon, tone: 'bg-chart-1/15 text-chart-1' },
  net_worth: { icon: LandmarkIcon, tone: 'bg-primary/10 text-primary' },
  owed: {
    icon: ArrowLeftRightIcon,
    tone: 'bg-chart-delta-good/15 text-chart-delta-good',
  },
  envelopes: { icon: PiggyBankIcon, tone: 'bg-chart-3/15 text-chart-3' },
  investments: {
    icon: ChartCandlestickIcon,
    tone: 'bg-chart-7/15 text-chart-7',
  },
}

/**
 * The dashboard's elements (#495) as the web draws them: what each is and
 * may be set to comes from `@capi/shared/dashboard`, shared with the phone
 * app; here, its icon and its badge's tone.
 */
export const ELEMENTS = Object.fromEntries(
  (Object.keys(LOOKS) as DashboardWidgetType[]).map((type) => [
    type,
    { type, ...ELEMENT_RULES[type], ...LOOKS[type] },
  ]),
) as Record<DashboardWidgetType, ElementInfo>
