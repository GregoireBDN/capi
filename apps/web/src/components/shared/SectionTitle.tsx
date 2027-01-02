import { cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { ChevronRightIcon, PlusIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/**
 * A section's title on the page, above its card (E: Budget, the dashboard,
 * Remboursements, Abonnements; 2026-12-15): bold, a step under the page title,
 * with what goes at its end (a total, « + Ajouter ») level with it. A
 * `note` is a few muted words under the name, as in the app (« 3 lignes ·
 * au 30 nov. », #1548).
 */
export function SectionTitle({
  id,
  title,
  end,
  note,
  level = 2,
  wrap = false,
  tight = false,
}: {
  id?: string
  title: ReactNode
  end?: ReactNode
  note?: string
  /** A title inside a section (« Fixes ») is an h3, drawn the same. */
  level?: 2 | 3
  /** Wraps on a narrow phone instead of being cut with … (a long title). */
  wrap?: boolean
  /** Only its text's height, as the app's: close to what it names. */
  tight?: boolean
}) {
  const Heading = level === 3 ? 'h3' : 'h2'
  const heading = (
    <Heading
      id={id}
      className={cn(
        'leading-tight font-bold tracking-tight',
        wrap ? 'min-w-0 text-balance' : 'truncate',
      )}
    >
      {title}
    </Heading>
  )
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 px-1',
        tight ? 'min-h-[31px]' : 'min-h-11',
      )}
    >
      {note ? (
        <div className="min-w-0">
          {heading}
          <p className="text-muted-foreground truncate text-xs">{note}</p>
        </div>
      ) : (
        heading
      )}
      {end}
    </div>
  )
}

/**
 * « + Ajouter » level with a section title, in full blue like the app's: seen on
 * every ground, the folded header's too (the owner, 2026-12-31); the « + »
 * alone under 360px.
 */
export function AddPill({
  label,
  disabled = false,
  iconOnly = false,
  onClick,
}: {
  /** What it adds, for readers: « Ajouter un budget ». */
  label: string
  /** The « + » alone on every width (beside another pill). */
  iconOnly?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'key-primary focus-visible:ring-ring/50 pointer-coarse:touch-hitbox relative inline-flex shrink-0 items-center gap-1 rounded-full text-xs font-semibold outline-none focus-visible:ring-[3px] disabled:opacity-40 [&_svg]:size-3.5',
        iconOnly
          ? 'size-[1.3rem] justify-center max-[360px]:size-[1.6rem]'
          : 'py-0.5 pr-2.5 pl-2 max-[360px]:size-[1.6rem] max-[360px]:justify-center max-[360px]:p-0',
      )}
    >
      <PlusIcon aria-hidden />
      {!iconOnly && <span className="max-[360px]:sr-only">Ajouter</span>}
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
  name,
  full = false,
  onClick,
}: {
  icon: ReactNode
  label: string
  /** The icon alone, the word for readers (beside another pill). */
  iconOnly?: boolean
  /** What it does, for readers, when the label is a value (« 1,7 % »). */
  name?: string
  /** In full blue, like `AddPill`: the section's one key. */
  full?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={name ?? (iconOnly ? label : undefined)}
      className={cn(
        full ? 'key-primary' : 'bg-glass-fill hover:bg-muted',
        'focus-visible:ring-ring/50 relative inline-flex shrink-0 items-center gap-1 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-semibold whitespace-nowrap outline-none pointer-coarse:touch-hitbox focus-visible:ring-[3px] [&_svg]:size-3.5',
      )}
    >
      {icon}
      {!iconOnly && label}
    </button>
  )
}
