import { Slot } from 'radix-ui'
import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * CARD ROWS
 *
 * A list whose every row is a white card of its own, on the page: accounts,
 * envelopes, people. One gap between the rows and one corner for all of
 * them, whatever the page and the row's height, so two lists never differ
 * (the owner, 2026-12-30). A list inside one card is `ItemList`.
 * ========================================================================= */

/** The row's surface alone, for a row that brings its own layout. */
const cardRowSurface =
  'card-surface rounded-card outline-none focus-visible:ring-ring/50 focus-visible:ring-[3px]'

/** The rows, one under the other, the same space between them everywhere. */
function CardRows({ className, ...props }: React.ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="card-rows"
      className={cn('space-y-2', className)}
      {...props}
    />
  )
}

type CardRowProps = React.ComponentProps<'div'> & {
  /** Render the card as its single child (a link, a button). */
  asChild?: boolean
}

/** One row: its card, what it holds in a line, centred. */
function CardRow({ asChild = false, className, ...props }: CardRowProps) {
  const Comp = asChild ? Slot.Root : 'div'
  return (
    <li data-slot="card-row">
      <Comp
        className={cn(
          cardRowSurface,
          'flex min-h-11 items-center gap-x-3 px-3 py-2.5 text-sm',
          className,
        )}
        {...props}
      />
    </li>
  )
}

export { CardRows, CardRow, cardRowSurface }
