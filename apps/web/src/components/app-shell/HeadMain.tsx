import { cn, Spinner } from '@capi/ui'
import { PlusIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** A page's main action: its round key at the end of the title's line. */
export interface PageMain {
  /** In full, for readers and the tooltip: « Ajouter un abonnement ». */
  label: string
  /** What it does, drawn: a « + » unless it updates the page's figure. */
  icon?: ReactNode
  onSelect: () => void
  loading?: boolean
  disabled?: boolean
  /** A phone has it already: the tab bar's « + » (an operation). */
  computerOnly?: boolean
}

/**
 * The page's round blue key (the owner, 2027-01-01, #1541): what it adds, or
 * on an account what updates its figure (a statement, a value), by its icon
 * alone. One a page; what adds to a section is a « + Ajouter » on its title
 * (`AddPill`). `globals.css` sizes it, folded or not.
 */
export function HeadMain({ main }: { main: PageMain | undefined }) {
  if (!main) return null
  return (
    <div
      data-head-part
      data-head-add="round"
      className={cn('ml-auto shrink-0', main.computerOnly && 'max-md:hidden')}
    >
      <button
        type="button"
        aria-label={main.label}
        title={main.label}
        aria-busy={main.loading || undefined}
        disabled={main.disabled || main.loading}
        onClick={main.onSelect}
        className="key-primary touch-hitbox focus-visible:ring-ring/50 relative flex items-center justify-center rounded-full outline-none focus-visible:ring-[3px] disabled:opacity-40"
      >
        {main.loading ? <Spinner /> : (main.icon ?? <PlusIcon aria-hidden />)}
      </button>
    </div>
  )
}
