import { cn } from '@capi/ui'
import type { AccountType } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS } from './account-types'

/**
 * An account's picture beside its name in the page header, like the other pages' tile (the owner, 2026-12-18: « le
 * logo du compte »): its type's icon on a tile of its colour.
 */
export function AccountLogo({ type }: { type: AccountType }) {
  const { icon: Icon, className } = ACCOUNT_TYPE_ICONS[type]
  return (
    <span
      aria-hidden
      data-testid="account-logo"
      className={cn(
        'mr-1 grid size-12 shrink-0 place-items-center rounded-2xl max-[360px]:mr-0 max-[360px]:size-10 max-[360px]:rounded-xl [&_svg]:size-6',
        className,
      )}
    >
      <Icon />
    </span>
  )
}
