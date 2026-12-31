import { Fragment, useRef } from 'react'
import type { ReactNode } from 'react'
import { useDiscreet } from '#/lib/discreet'
import { PlaceContext } from '#/lib/kept-place'
import type { Place } from '#/lib/kept-place'

/**
 * Draws a screen anew when « Mode discret » changes: no amount written before
 * the change can stay. Every navigator gives it to its screens. The page
 * stays where the reader had it (`lib/kept-place`, `Screen`).
 */
export function Redraw({ children }: { children: ReactNode }) {
  const place = useRef<Place | null>(null)
  return (
    <PlaceContext.Provider value={place}>
      <Fragment key={String(useDiscreet())}>{children}</Fragment>
    </PlaceContext.Provider>
  )
}
