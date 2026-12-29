import {
  Bell,
  Bitcoin,
  Calendar,
  CalendarCheck,
  CalendarClock,
  ChartLine,
  Fingerprint,
  Gauge,
  Gift,
  HandCoins,
  KeyRound,
  Landmark,
  Link,
  ListChecks,
  LogIn,
  PencilLine,
  PiggyBank,
  Receipt,
  Repeat,
  Shield,
  Sparkles,
  Tag,
  TrendingUp,
  TriangleAlert,
  Upload,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { FamilyTone, NotificationFamily } from '@capi/shared/notifications'
import type { Tone } from '#/lib/theme'

/** Each family's icon; its words are `@capi/shared/notifications`. */
export const FAMILY_ICONS: Record<NotificationFamily, LucideIcon> = {
  reminders: Bell,
  budget: Wallet,
  subscriptions: Repeat,
  friends: Users,
  investments: ChartLine,
  security: Shield,
}

/** The app's colour for a family's tone. */
export const TONES: Record<FamilyTone, Tone> = {
  primary: 'primary',
  warning: 'warning',
  info: 'chart1',
  success: 'chart3',
  green: 'chart6',
  danger: 'destructive',
}

/** Each notification's icon; one without an icon is not shown. */
export const KIND_ICONS: Record<string, LucideIcon> = {
  note_my_day: PencilLine,
  statement_to_import: Upload,
  bank_consent: Landmark,
  close_month: CalendarCheck,
  prepare_budget: Wallet,
  to_review: ListChecks,
  investment_values: ChartLine,
  repayments_to_link: HandCoins,
  budget_almost_reached: Gauge,
  budget_over: TriangleAlert,
  ahead_of_month: TrendingUp,
  month_end_below_threshold: ChartLine,
  envelope_filled: PiggyBank,
  envelope_due: CalendarClock,
  gift_card_expiring: Gift,
  debit_tomorrow: Calendar,
  expected_not_arrived: Receipt,
  price_changed: Tag,
  subscription_detected: Sparkles,
  prepaid_renewal: Repeat,
  friend_repaid: HandCoins,
  repayment_requested: HandCoins,
  shared_expense_added: Users,
  link_requested: Link,
  shared_budget_changed: Wallet,
  invitation_accepted: UserPlus,
  crypto_prices_stale: Bitcoin,
  wallet_sync_failed: Repeat,
  security_new_sign_in: LogIn,
  security_sign_in_changed: Fingerprint,
  security_token_created: KeyRound,
}
