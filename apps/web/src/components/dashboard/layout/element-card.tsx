import { Card, cn, Skeleton } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { ChevronRightIcon, Settings2Icon } from 'lucide-react'
import type { ReactNode } from 'react'

/** The card, rows and empty states every dashboard element shares (#495). */

export function ElementCard({
  title,
  to,
  search,
  children,
  className,
}: {
  title: ReactNode
  to: LinkProps['to']
  search?: LinkProps['search']
  children: ReactNode
  className?: string
}) {
  return (
    <Card className={cn('min-w-0 gap-0.5 px-2 pt-1.5 pb-2', className)}>
      <h2 className="text-sm font-normal">
        <Link
          to={to}
          search={search as never}
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring flex min-h-9 items-center justify-between gap-3 rounded-md px-2 text-xs outline-none focus-visible:ring-2"
        >
          {title}
          <ChevronRightIcon aria-hidden className="size-4 shrink-0" />
        </Link>
      </h2>
      {children}
    </Card>
  )
}

/** One row of an element: a badge, a name, a figure, the whole row a link. */
export function ElementRow({
  badge,
  title,
  detail,
  value,
  valueClassName,
  link,
}: {
  badge: ReactNode
  title: ReactNode
  detail?: ReactNode
  value: ReactNode
  valueClassName?: string
  link: { to: LinkProps['to']; params?: LinkProps['params'] }
}) {
  return (
    <li>
      <Link
        to={link.to}
        params={link.params as never}
        className="hover:bg-muted/60 focus-visible:ring-ring flex min-h-11 items-center gap-3 rounded-lg px-2 py-1 text-sm outline-none focus-visible:ring-2"
      >
        {badge}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{title}</span>
          {detail && (
            <span className="text-muted-foreground block text-xs">
              {detail}
            </span>
          )}
        </span>
        <span
          className={cn(
            'shrink-0 font-semibold whitespace-nowrap tabular-nums',
            valueClassName,
          )}
        >
          {value}
        </span>
      </Link>
    </li>
  )
}

export function Loading() {
  return (
    <div aria-busy="true" aria-label="Chargement" className="px-2">
      <Skeleton className="h-11 w-full" />
    </div>
  )
}

/** A quiet line in place of the figures: nothing to show, or not loaded. */
export function Quiet({ children }: { children: ReactNode }) {
  return (
    <p className="text-muted-foreground flex min-h-11 items-center gap-2 px-2 text-sm">
      {children}
    </p>
  )
}

/** An element whose chosen accounts were all deleted: say so, offer to choose. */
export function NoAccountLeft({ onEdit }: { onEdit?: () => void }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-2 px-2 text-sm">
      <span className="text-muted-foreground">Aucun compte</span>
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="text-primary relative inline-flex items-center gap-1 font-medium pointer-coarse:touch-hitbox"
        >
          <Settings2Icon aria-hidden className="size-4" />
          Choisir
        </button>
      )}
    </div>
  )
}

/** The accounts an element shows: the chosen ones, or every one it takes. */
export function pickAccounts<T extends { id: string }>(
  accounts: T[],
  chosen: string[] | null,
): T[] {
  if (chosen === null) return accounts
  // In the chosen order (« Mon ordre »).
  const byId = new Map(accounts.map((account) => [account.id, account]))
  return chosen.flatMap((id) => byId.get(id) ?? [])
}

/* ---------------------------------------------------------------------------
 * Soldes
 * ------------------------------------------------------------------------- */

/** What each account holds in envelopes (#429), by account id. */
