import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type EmptyStateProps = Omit<React.ComponentProps<'div'>, 'title'> & {
  /** A lucide icon, drawn big in a disc tinted with `tone`. */
  icon?: React.ReactNode
  /**
   * A few words saying what is missing (« Pas encore de budget »). Never a
   * sentence of explanation: the screen is understood without reading
   * (the owner, 2026-12-05).
   */
  title: React.ReactNode
  /**
   * One short line of facts under the title (« 3 documents · 2 Mo »), never
   * a sentence: what a sentence would say goes in the screen the action
   * opens.
   */
  note?: React.ReactNode
  /**
   * The action that fixes it: one primary button, then at most one small
   * ghost button for the other way (« À la main »).
   */
  actions?: React.ReactNode
  /** The disc's colour, a CSS colour or token (default: the primary). */
  tone?: string
  /**
   * `page`: a card standing on its own in a page.
   * `inline`: inside a card or a chart area, a smaller disc, no frame.
   */
  variant?: 'page' | 'inline'
}

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/**
 * Empty State (« B · Grande pastille », the owner's choice of 2026-12-05):
 * a big tinted disc with the icon, a few words, one clear action. The app's
 * only empty state (#1103): no paragraph, what it would say goes in the
 * screen the action opens.
 */
function EmptyState({
  icon,
  title,
  note,
  actions,
  tone = 'var(--primary)',
  variant = 'page',
  className,
  ...props
}: EmptyStateProps) {
  const inline = variant === 'inline'
  return (
    <div
      data-slot="empty"
      data-variant={variant}
      className={cn(
        'rounded-card flex w-full min-w-0 flex-1 flex-col items-center justify-center text-center text-balance',
        inline ? 'gap-3 p-3' : 'card-surface gap-4 p-6',
        className,
      )}
      {...props}
    >
      <div
        data-slot="empty-header"
        className="flex max-w-sm flex-col items-center gap-3"
      >
        {icon && (
          <span
            aria-hidden
            data-slot="empty-icon"
            className={cn(
              'flex shrink-0 items-center justify-center rounded-full',
              inline ? 'size-14 [&_svg]:size-7' : 'size-20 [&_svg]:size-10',
              '[&_svg]:pointer-events-none [&_svg]:shrink-0',
            )}
            style={{
              color: `color-mix(in oklab, ${tone} 85%, var(--foreground))`,
              background: `radial-gradient(circle at 30% 25%, color-mix(in srgb, ${tone} 28%, transparent), color-mix(in srgb, ${tone} 12%, transparent))`,
              boxShadow: `0 0.4rem 1.2rem color-mix(in srgb, ${tone} 22%, transparent)`,
            }}
          >
            {icon}
          </span>
        )}
        <div
          data-slot="empty-title"
          className="font-heading text-base font-semibold tracking-tight"
        >
          {title}
        </div>
        {note && (
          <p
            data-slot="empty-note"
            className="text-muted-foreground text-sm tabular-nums"
          >
            {note}
          </p>
        )}
      </div>
      {actions && (
        <div
          data-slot="empty-content"
          className="flex w-full max-w-sm min-w-0 flex-col items-center gap-1.5 text-sm"
        >
          {actions}
        </div>
      )}
    </div>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { EmptyState }
export type { EmptyStateProps }
