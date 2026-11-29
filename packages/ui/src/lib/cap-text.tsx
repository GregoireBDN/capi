import * as React from 'react'

import { cn } from './utils'

/**
 * Wraps the plain text among `children` (strings and numbers, each run of
 * them in one span) in a `cap-trim` span, so a control centres its label on
 * the capitals (#563). Elements are left as they are: a caller passing its
 * own span gives it `cap-trim` itself.
 */
export function capText(
  children: React.ReactNode,
  className?: string,
): React.ReactNode {
  const parts: React.ReactNode[] = []
  let run: (string | number)[] = []
  const flush = () => {
    if (run.length === 0) return
    parts.push(
      <span
        key={`cap-${parts.length}`}
        data-slot="cap-text"
        className={cn('cap-trim', className)}
      >
        {run}
      </span>,
    )
    run = []
  }
  React.Children.toArray(children).forEach((child) => {
    if (typeof child === 'string' || typeof child === 'number') {
      run.push(child)
    } else {
      flush()
      parts.push(child)
    }
  })
  flush()
  return parts
}
