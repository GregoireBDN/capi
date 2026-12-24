import {
  ArrowLeftRight,
  CalendarClock,
  ChartCandlestick,
  Inbox,
  Landmark,
  PiggyBank,
  Receipt,
  ShoppingCart,
  Target,
  Wallet,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { Tone } from '#/lib/theme'
import type { DashboardWidgetType } from '#/api/types.gen'

/** Each element's badge in « Personnaliser », the web app's own. */
export const ELEMENT_LOOKS: Record<
  DashboardWidgetType,
  { icon: LucideIcon; tone: Tone }
> = {
  todo: { icon: Inbox, tone: 'warning' },
  left_to_spend: { icon: Target, tone: 'primary' },
  tracked_budgets: { icon: ShoppingCart, tone: 'chart2' },
  month_flows: { icon: Receipt, tone: 'chart4' },
  upcoming_debits: { icon: CalendarClock, tone: 'chart1' },
  forecast: { icon: CalendarClock, tone: 'muted' },
  balances: { icon: Wallet, tone: 'chart1' },
  net_worth: { icon: Landmark, tone: 'primary' },
  owed: { icon: ArrowLeftRight, tone: 'good' },
  envelopes: { icon: PiggyBank, tone: 'chart3' },
  investments: { icon: ChartCandlestick, tone: 'chart7' },
}
