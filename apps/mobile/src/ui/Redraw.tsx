import { Fragment } from 'react'
import type { ReactNode } from 'react'
import { useDiscreet } from '#/lib/discreet'

/**
 * Draws a screen anew when « Mode discret » changes: no amount written before
 * the change can stay. Every navigator gives it to its screens.
 */
export function Redraw({ children }: { children: ReactNode }) {
  return <Fragment key={String(useDiscreet())}>{children}</Fragment>
}
