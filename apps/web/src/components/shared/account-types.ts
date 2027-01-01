import { ACCOUNT_GLYPHS } from '@capi/shared/account-glyphs'
import { ACCOUNT_TONES } from '@capi/shared/tones'
import type { FamilyTone } from '@capi/shared/tones'
import type { AccountType } from '#/api/types.gen'
import { accountGlyphIcon } from './Glyph'

/** A family's colour as a CSS value, light and dark from the chart tokens. */
export const TONE_COLORS: Record<FamilyTone, string> = {
  chart1: 'var(--chart-1)',
  chart2: 'var(--chart-2)',
  chart5: 'var(--chart-5)',
  chart6: 'var(--chart-6)',
  chart7: 'var(--chart-7)',
}

const TONE_BADGES: Record<FamilyTone, string> = {
  chart1: 'bg-chart-1 text-white',
  chart2: 'bg-chart-2 text-white',
  chart5: 'bg-chart-5 text-white',
  chart6: 'bg-chart-6 text-white',
  chart7: 'bg-chart-7 text-white',
}

/**
 * How an account type is drawn: its solid icon (`ACCOUNT_GLYPHS`), white on
 * its family's full colour (`ACCOUNT_TONES`, #1723).
 */
const look = (type: AccountType) => ({
  icon: accountGlyphIcon(ACCOUNT_GLYPHS[type]),
  /** The round badge of the account lists. */
  className: TONE_BADGES[ACCOUNT_TONES[type]],
  /** The same colour as a CSS value (a filter set on it is tinted, #406). */
  color: TONE_COLORS[ACCOUNT_TONES[type]],
})

export const ACCOUNT_TYPE_ICONS: Record<
  AccountType,
  ReturnType<typeof look>
> = {
  checking: look('checking'),
  savings: look('savings'),
  brokerage: look('brokerage'),
  securities: look('securities'),
  life_insurance: look('life_insurance'),
  employee_savings: look('employee_savings'),
  crypto: look('crypto'),
  meal_voucher: look('meal_voucher'),
  gift_card: look('gift_card'),
}
