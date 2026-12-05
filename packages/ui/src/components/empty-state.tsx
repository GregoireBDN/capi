import * as React from 'react'

import { cn } from '../lib/utils'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from './empty'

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
   * @deprecated Never add one: the screen is understood without reading.
   * Kept only for the Abonnements page until its redesign drops it.
   */
  description?: React.ReactNode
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
 * a big tinted disc with the icon, a few words, one clear action. No
 * paragraph: what it would say goes in the screen the action opens.
 */
function EmptyState({
  icon,
  title,
  description,
  actions,
  tone = 'var(--primary)',
  variant = 'page',
  className,
  ...props
}: EmptyStateProps) {
  const inline = variant === 'inline'
  return (
    <Empty
      data-variant={variant}
      className={cn(inline ? 'gap-3 p-3' : 'glass-card gap-4', className)}
      {...props}
    >
      <EmptyHeader className="gap-3">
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
        <EmptyTitle className="text-base font-semibold">{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {actions && <EmptyContent className="gap-1.5">{actions}</EmptyContent>}
    </Empty>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { EmptyState }
export type { EmptyStateProps }
