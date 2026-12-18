import { cn } from '@capi/ui'
import { PlusIcon } from 'lucide-react'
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
