import { Card, cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { ChevronRightIcon, PlusIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/**
 * A section's title on the page, above its card (E: Budget, the dashboard,
 * Dépenses partagées, Abonnements; 2026-12-15): bold, a step under the page title,
 * with what goes at its end (a total, « + Ajouter ») level with it.
 */
export function SectionTitle({
  id,
  title,
  end,
  level = 2,
  wrap = false,
}: {
  id?: string
  title: ReactNode
  end?: ReactNode
  /** A title inside a section (« Fixes ») is an h3, drawn the same. */
  level?: 2 | 3
  /** Wraps on a narrow phone instead of being cut with … (a long title). */
  wrap?: boolean
}) {
  const Heading = level === 3 ? 'h3' : 'h2'
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 px-1">
      <Heading
        id={id}
        className={cn(
          'leading-tight font-bold tracking-tight',
          wrap ? 'min-w-0 text-balance' : 'truncate',
        )}
      >
        {title}
      </Heading>
      {end}
    </div>
  )
}

/** « + Ajouter » level with a section title; the « + » alone under 360px. */
export function AddPill({
  label,
  disabled = false,
  onClick,
}: {
  /** What it adds, for readers: « Ajouter un budget ». */
  label: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      className="bg-glass-fill hover:bg-muted focus-visible:ring-ring/50 pointer-coarse:touch-hitbox relative inline-flex shrink-0 items-center gap-1 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-semibold outline-none focus-visible:ring-[3px] disabled:opacity-40 max-[360px]:size-[1.6rem] max-[360px]:justify-center max-[360px]:p-0 [&_svg]:size-3.5"
    >
      <PlusIcon aria-hidden />
      <span className="max-[360px]:sr-only">Ajouter</span>
    </button>
  )
}

/**
 * « Tout voir › » level with a section title (E, the dashboard's titles):
 * the quiet pill to the section's whole page.
 */
export function SeePill({
  label,
  to,
  search,
  params,
}: {
  label: string
  to: LinkProps['to']
  search?: LinkProps['search']
  params?: LinkProps['params']
}) {
  return (
    <Link
      to={to}
      search={search as never}
      params={params as never}
      className="bg-glass-fill hover:bg-muted focus-visible:ring-ring/50 relative inline-flex shrink-0 items-center gap-0.5 rounded-full py-0.5 pr-1.5 pl-2.5 text-xs font-semibold whitespace-nowrap outline-none pointer-coarse:touch-hitbox focus-visible:ring-[3px] [&_svg]:size-3.5"
    >
      {label}
      <ChevronRightIcon aria-hidden />
    </Link>
  )
}

/** An icon and a word level with a section title: « ⇆ Déplacer ». */
export function ActionPill({
  icon,
  label,
  iconOnly = false,
  onClick,
}: {
  icon: ReactNode
  label: string
  /** The icon alone, the word for readers (beside another pill). */
  iconOnly?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={iconOnly ? label : undefined}
      className="bg-glass-fill hover:bg-muted focus-visible:ring-ring/50 relative inline-flex shrink-0 items-center gap-1 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-semibold whitespace-nowrap outline-none pointer-coarse:touch-hitbox focus-visible:ring-[3px] [&_svg]:size-3.5"
    >
      {icon}
      {!iconOnly && label}
    </button>
  )
}

/**
 * A titled section (E, #1093): its title on the page, what it holds in a
 * card under it.
 */
export function SectionCard({
  id,
  title,
  end,
  wrap,
  cardClassName,
  children,
}: {
  id: string
  title: ReactNode
  end?: ReactNode
  wrap?: boolean
  cardClassName?: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-1.5">
      <SectionTitle id={id} title={title} end={end} wrap={wrap} />
      <Card className={cn('min-w-0 py-4', cardClassName)}>{children}</Card>
    </section>
  )
}
