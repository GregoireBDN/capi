import {
  BitcoinIcon,
  BriefcaseIcon,
  ChartCandlestickIcon,
  ChartLineIcon,
  GiftIcon,
  PiggyBankIcon,
  UmbrellaIcon,
  UtensilsIcon,
  WalletIcon,
} from 'lucide-react'
import { ACCOUNT_TONES } from '@capi/shared/tones'
import type { FamilyTone } from '@capi/shared/tones'
import type { LucideIcon } from 'lucide-react'
import type { AccountType } from '#/api/types.gen'

/** A family's colour as a CSS value, light and dark from the chart tokens. */
export const TONE_COLORS: Record<FamilyTone, string> = {
  chart1: 'var(--chart-1)',
  chart2: 'var(--chart-2)',
  chart5: 'var(--chart-5)',
  chart6: 'var(--chart-6)',
  chart7: 'var(--chart-7)',
}

const TONE_BADGES: Record<FamilyTone, string> = {
  chart1: 'bg-chart-1/15 text-chart-1',
  chart2: 'bg-chart-2/15 text-chart-2',
  chart5: 'bg-chart-5/15 text-chart-5',
  chart6: 'bg-chart-6/15 text-chart-6',
  chart7: 'bg-chart-7/15 text-chart-7',
}

/**
 * How an account type is drawn: its icon on a tint of its family's colour
 * (`ACCOUNT_TONES`, #1723).
 */
const look = (type: AccountType, icon: LucideIcon) => ({
  icon,
  /** The round badge of the account lists. */
  className: TONE_BADGES[ACCOUNT_TONES[type]],
  /** The same colour as a CSS value (a filter set on it is tinted, #406). */
  color: TONE_COLORS[ACCOUNT_TONES[type]],
})

export const ACCOUNT_TYPE_ICONS: Record<
  AccountType,
  ReturnType<typeof look>
> = {
  checking: look('checking', WalletIcon),
  savings: look('savings', PiggyBankIcon),
  brokerage: look('brokerage', ChartCandlestickIcon),
  securities: look('securities', ChartLineIcon),
  life_insurance: look('life_insurance', UmbrellaIcon),
  employee_savings: look('employee_savings', BriefcaseIcon),
  crypto: look('crypto', BitcoinIcon),
  meal_voucher: look('meal_voucher', UtensilsIcon),
  gift_card: look('gift_card', GiftIcon),
}
