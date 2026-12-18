import { cn } from '@capi/ui'
import type { AccountType } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS } from './account-types'
import { TileBackBadge } from './TileBackBadge'

/**
 * An account's picture in its page header, like the other pages' tile:
 * its type's icon on a tile of its colour. With `back` a small « ‹ » sits on
 * its corner and the tile is the way back (the owner, 2026-12-18: « intégrer le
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
        'relative mr-1 grid size-12 shrink-0 place-items-center rounded-2xl max-[360px]:mr-0 max-[360px]:size-10 max-[360px]:rounded-xl [&>svg]:size-6',
        className,
      )}
    >
      <Icon />
      {back && <TileBackBadge />}
    </span>
  )
}
