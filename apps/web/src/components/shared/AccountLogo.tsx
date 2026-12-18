import { cn } from '@capi/ui'
import type { AccountType } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS } from './account-types'

/**
 * An account's picture beside its big figure (the owner, 2026-12-18: « le
 * logo du compte »): its type's icon on a tile of its colour.
 */
export function AccountLogo({ type }: { type: AccountType }) {
  const { icon: Icon, className } = ACCOUNT_TYPE_ICONS[type]
  return (
    <span
      aria-hidden
      data-testid="account-logo"
      className={cn(
        'grid size-14 place-items-center rounded-2xl max-[360px]:size-12 [&_svg]:size-7',
        className,
      )}
    >
      <Icon />
    </span>
  )
}
