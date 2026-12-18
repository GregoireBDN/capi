import { cn } from '@capi/ui'
import { ChevronLeftIcon } from 'lucide-react'
import type { AccountType } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS } from './account-types'

/**
 * An account's picture in its page header, like the other pages' tile:
 * its type's icon on a tile of its colour. With `back` it carries the
 * « ‹ » and is the way back itself (the owner, 2026-12-18: « intégrer le
 * bouton retour dans le badge »).
 */
export function AccountLogo({
  type,
  back = false,
}: {
  type: AccountType
  back?: boolean
}) {
  const { icon: Icon, className } = ACCOUNT_TYPE_ICONS[type]
  return (
    <span
      aria-hidden
      data-testid="account-logo"
      className={cn(
        'mr-1 flex h-12 shrink-0 items-center justify-center rounded-2xl max-[360px]:mr-0 max-[360px]:h-10 max-[360px]:rounded-xl [&_svg]:size-6',
        back
          ? 'gap-0.5 pr-2.5 pl-1.5 max-[360px]:pr-2 max-[360px]:pl-1'
          : 'w-12 max-[360px]:w-10',
        className,
      )}
    >
      {back && <ChevronLeftIcon className="!size-5" />}
      <Icon />
    </span>
  )
}
