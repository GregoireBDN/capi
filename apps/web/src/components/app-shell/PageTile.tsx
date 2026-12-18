import type { ReactNode } from 'react'
import type { PageBackLink } from './PageBack'
import { ChevronLeftIcon } from 'lucide-react'

/**
 * A page's picture before its title (`PageHeader` `leading`): its tab bar
 * icon on a primary tile (Budget in E, the owner's « C · Titre et mois
 * ensemble », 2026-12-15). Smaller on the narrowest phones. With `back`
 * (a page opened from the menu, with `PageHeader`'s `back`), a small
 * round « ‹ » on its bottom-left corner and the tile goes back (the owner,
 * 2026-12-18: « une petite pastille de la petite pastille »).
 */
export function PageTile({
  icon,
  back = false,
}: {
  icon: ReactNode
  back?: boolean
}) {
  return (
    <span
      aria-hidden
      data-testid="page-tile"
      className="bg-primary text-primary-foreground relative mr-1 grid size-12 shrink-0 place-items-center rounded-2xl shadow-[0_8px_18px_-10px_var(--primary)] max-[360px]:mr-0 max-[360px]:size-10 max-[360px]:rounded-xl [&>svg]:size-6"
    >
      {icon}
      {back && <BackBadge />}
    </span>
  )
}

/** The small round « ‹ » on a tile's bottom-left corner. */
export function BackBadge() {
  return (
    <span className="bg-card text-primary shadow-glass-sm absolute -bottom-1.5 -left-1.5 grid size-6 place-items-center rounded-full">
      <ChevronLeftIcon className="size-4" />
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
