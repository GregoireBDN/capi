import type { AccountType } from '#/api/types.gen'
import { ACCOUNT_ICONS } from '#/lib/icons'
import type { Theme } from '#/lib/theme'
import type { MoneyBadge } from './MoneyBadge'

/** An account on a money panel's card (#1631): its type's icon and colour. */
export function accountBadge(type: AccountType, theme: Theme): MoneyBadge {
  const { icon, tone } = ACCOUNT_ICONS[type]
  return { icon, color: theme[tone] }
}
