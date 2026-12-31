import { useRouterState } from '@tanstack/react-router'
import { SearchIcon } from 'lucide-react'
import { Button, cn } from '@capi/ui'
import { CHROME_DISC } from '#/components/app-shell'
import { ROUTES } from '#/lib/routes'
import { setSearchOpen } from '#/lib/search-open'

/**
 * The header's magnifier on a phone (#1570, the owner's choice,
 * 2026-12-27: « dans le nouveau header »): the search that finds anything,
 * from every page, before the eye and with its disc. A computer opens the
 * same search from the sidebar's row and by ⌘K. On the dashboard, whose own
 * field opens it (#1670), only once that field has become it (`data-waits`,
 * `field-flight.ts`).
 */
export function SearchKey({ className }: { className?: string }) {
  const onDashboard = useRouterState({
    select: (state) => state.location.pathname === ROUTES.dashboard,
  })
  return (
    <Button
      type="button"
      variant="secondary"
      iconOnly
      data-head-key="search"
      data-waits={onDashboard || undefined}
      aria-label="Rechercher"
      title="Rechercher"
      onClick={() => setSearchOpen(true)}
      className={cn(
        CHROME_DISC,
        'rounded-full bg-clip-border md:hidden [&_svg]:size-[20px]',
        className,
      )}
    >
      <SearchIcon />
    </Button>
  )
}
