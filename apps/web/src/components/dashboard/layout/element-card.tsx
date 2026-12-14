import { Card, cn, Skeleton } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { ChevronRightIcon, ClockIcon, Settings2Icon } from 'lucide-react'
import type { ReactNode } from 'react'

/** The card, rows and empty states every dashboard element shares (#495). */

/**
 * A dashboard section's title on the page, the whole line a link to its
 * page: the title (and a short muted subtitle under it, e.g. « 9 comptes »)
 * on the left, the same small « Voir › » pill on the right for every
 * section (owner, 2026-12-14: the bare chevron read poorly and only
 * « Budgets suivis » had a word).
 */
export function ElementTitle({
  title,
  subtitle,
  to,
  search,
  id,
}: {
  title: ReactNode
  subtitle?: ReactNode
  to: LinkProps['to']
  search?: LinkProps['search']
  id?: string
}) {
  return (
    <h2 id={id}>
      {/* The title larger and bold (« D · Plus d’air, titre plus grand »),
          the « Voir » pill level with it, the subtitle under it (« B »). */}
      <Link
        to={to}
        search={search as never}
        className="group focus-visible:ring-ring grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-md px-1 outline-none focus-visible:ring-2"
      >
        <span className="truncate text-[1.2em] leading-tight font-bold tracking-tight">
          {title}
        </span>
        <span
          aria-hidden
          className="bg-glass-fill group-hover:bg-muted inline-flex shrink-0 items-center gap-0.5 rounded-full py-0.5 pr-1.5 pl-2.5 text-xs font-semibold"
        >
          Voir
          <ChevronRightIcon aria-hidden className="size-3.5" />
        </span>
        {subtitle && (
          <span className="text-muted-foreground col-span-2 block text-xs font-normal">
            {subtitle}
          </span>
        )}
      </Link>
    </h2>
  )
}

/**
 * An element: its title on the page (`ElementTitle`), then its content in a
 * card under it (owner, 2026-12-13, #1089: titles out of the cards read
 * better, as in E's « Sans cartes en haut »).
 */
export function ElementCard({
  title,
  subtitle,
  to,
  search,
  children,
  className,
}: {
  title: ReactNode
  subtitle?: ReactNode
  to: LinkProps['to']
  search?: LinkProps['search']
  children: ReactNode
  className?: string
}) {
  return (
    <section className="min-w-0 space-y-1.5">
      <ElementTitle title={title} subtitle={subtitle} to={to} search={search} />
      <Card className={cn('min-w-0 gap-0.5 px-2 py-2', className)}>
        {children}
      </Card>
    </section>
  )
}

/**
 * A value that is old (the owner's « P1 · Petite horloge », 2026-12-11): a
 * small amber clock before the amount, no words.
 */
export function StaleClock() {
  return (
    <span
      role="img"
      aria-label="Valeur ancienne"
      className="bg-warning/20 text-warning-foreground dark:text-warning grid size-5 shrink-0 place-items-center rounded-full"
    >
      <ClockIcon aria-hidden className="size-3" />
    </span>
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
