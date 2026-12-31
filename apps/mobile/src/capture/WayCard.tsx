import type { ReactNode } from 'react'
import { useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Card } from '#/ui/Card'
import { TALL } from '#/ui/Sheet'

/** What the panel holds around the card: its title, the keys, their air. */
const AROUND = 194
/** On a small screen the card keeps this, and the panel scrolls. */
const LEAST = 330

/**
 * The one white card of the panel: it fills it and stops above the keys. A
 * panel's height is a share of the screen under the status bar: counted
 * without it, the card went under the keys on an iPhone (2026-12-31).
 */
export function WayCard({ children }: { children: ReactNode }) {
  const { height } = useWindowDimensions()
  const { top } = useSafeAreaInsets()
  return (
    <Card
      style={{
        minHeight: Math.max(LEAST, Math.round((height - top) * TALL) - AROUND),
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
