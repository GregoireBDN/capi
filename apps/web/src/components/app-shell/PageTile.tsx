import type { ReactNode } from 'react'

/**
 * A page's picture before its title (`PageHeader` `leading`): its tab bar
 * icon on a primary tile (Budget in E, the owner's « C · Titre et mois
 * ensemble », 2026-12-15). Smaller on the narrowest phones.
 */
export function PageTile({ icon }: { icon: ReactNode }) {
  return (
    <span
      aria-hidden
      data-testid="page-tile"
      className="bg-primary text-primary-foreground mr-1 grid size-12 shrink-0 place-items-center rounded-2xl shadow-[0_8px_18px_-10px_var(--primary)] max-[360px]:mr-0 max-[360px]:size-10 max-[360px]:rounded-xl [&_svg]:size-6"
    >
      {icon}
    </span>
  )
}
