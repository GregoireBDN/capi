import { ChevronLeftIcon } from 'lucide-react'

/**
 * The way back drawn on a page's picture (the owner, 2026-12-18: « une
 * petite pastille de la petite pastille »): a small round « ‹ » on the
 * tile's bottom-left corner. The ONE badge of every tile that goes back
 * (`PageTile` with `back`, `AccountLogo` with `back`): its parent is
 * `relative` and is itself the link (`PageHeader`'s `back` + `leading`).
 */
export function TileBackBadge() {
  return (
    <span
      aria-hidden
      data-testid="tile-back-badge"
      className="bg-card text-primary shadow-glass-sm absolute -bottom-1.5 -left-1.5 grid size-6 place-items-center rounded-full"
    >
      <ChevronLeftIcon className="size-4" />
    </span>
  )
}
