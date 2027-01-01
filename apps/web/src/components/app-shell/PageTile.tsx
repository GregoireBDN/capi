import { PAGE_TILE_CORNER } from '@capi/shared/page-tile'
import type { ReactNode } from 'react'
import type { PageBackLink } from './PageBack'
import { TileBackBadge } from '#/components/shared'
import { ROUTES } from '#/lib/routes'

/**
 * A page's picture before its title (`PageHeader` `leading`): its tab bar
 * icon on a primary tile with the corners of the dashboard’s calendar page
 * (`DayCalendar`, the owner, 2026-12-24) and of the phone app's tile, one
 * shape at every size (`PAGE_TILE_CORNER`, #1636; Budget in E, the owner's
 * « C · Titre et mois ensemble », 2026-12-15). Smaller on the narrowest phones. With `back`
 * (a page opened from the menu, with `PageHeader`'s `back`), a small
 * round « ‹ » on its bottom-left corner and the tile goes back (the owner,
 * 2026-12-18: « une petite pastille de la petite pastille »).
 */
export function PageTile({
  icon,
  back = false,
  color,
}: {
  icon: ReactNode
  back?: boolean
  /**
   * A tile of the page's own colour (an envelope's, #1095; an account's
   * type, #1636), white icon.
   */
  color?: string
}) {
  return (
    <span
      aria-hidden
      data-testid="page-tile"
      className="bg-primary text-primary-foreground relative mr-1 grid size-12 shrink-0 place-items-center shadow-[0_8px_18px_-10px_var(--primary)] max-[360px]:mr-0 max-[360px]:size-10 [&>svg]:size-6"
      style={{
        borderRadius: `${PAGE_TILE_CORNER * 100}%`,
        ...(color && {
          background: color,
          color: 'white',
          boxShadow: `0 8px 18px -10px ${color}`,
        }),
      }}
    >
      {icon}
      {back && <TileBackBadge />}
    </span>
  )
}

/**
 * `PageHeader`'s `back` and `leading` of a page opened from the menu
 * (Patrimoine, Relevés, Documents): its tile goes back to the menu (the
 * owner, 2026-12-18).
 */
export function menuPageLead(icon: ReactNode) {
  return {
    back: { label: 'Menu', to: '/menu' } satisfies PageBackLink,
    leading: <PageTile icon={icon} back />,
  }
}

/** The same for a page opened from an account: its tile goes back to it (#1277). */
export function accountPageLead(
  icon: ReactNode,
  account: { id: string; name: string },
) {
  return {
    back: {
      label: account.name,
      to: ROUTES.account,
      params: { accountId: account.id },
    } satisfies PageBackLink,
    leading: <PageTile icon={icon} back />,
  }
}
