import type { ReactNode } from 'react'
import { Card } from '#/ui/Card'

/** On a small screen the card keeps this, and the panel scrolls. */
const LEAST = 330

/**
 * The one white card of the panel: it takes the room left above the keys, by
 * layout: a height counted from the screen went under them on the owner's
 * iPhone (2026-12-31).
 */
export function WayCard({ children }: { children: ReactNode }) {
  return (
    <Card
      style={{
        flexGrow: 1,
        minHeight: LEAST,
        padding: 18,
        gap: 20,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {children}
    </Card>
  )
}
