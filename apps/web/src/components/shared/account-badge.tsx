import type { ReactNode } from 'react'
import type { AccountType } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS } from './account-types'

/** An account on a money panel's card (#1631): its type's icon and colour. */
export function accountBadge(type: AccountType): {
  color: string
  children: ReactNode
} {
  const { icon: Icon, color } = ACCOUNT_TYPE_ICONS[type]
  return { color, children: <Icon aria-hidden strokeWidth={1.9} /> }
}
