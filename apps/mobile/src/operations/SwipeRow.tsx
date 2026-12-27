import { Check, Flag, Tag } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useRef } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable'
import type { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable'
import { ink, pale, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'

/** What a swipe to the left does to a row. */
export type Swipe = 'validate' | 'file' | 'review'

const WIDTH = 96

const LOOKS: Record<
  Swipe,
  { label: string; icon: LucideIcon; tone: (theme: Theme) => string }
> = {
  validate: { label: 'Valider', icon: Check, tone: (theme) => theme.good },
  file: { label: 'Classer', icon: Tag, tone: (theme) => theme.primary },
  review: { label: 'À revoir', icon: Flag, tone: (theme) => theme.warning },
}

/** The one a row gets: validated, filed when it has no category, or put back. */
export function swipeOf(item: {
  needsReview: boolean
  categoryId: string | null
}): Swipe {
  if (!item.needsReview) return 'review'
  return item.categoryId === null ? 'file' : 'validate'
}

export const swipeLabel = (swipe: Swipe) => LOOKS[swipe].label

/**
 * A row slid to the left (#1335, the owner's choice: one gesture, one way):
 * what it will do shows under it, and it is done once the row is let go
 * past the threshold. The row comes back by itself.
 */
export function SwipeRow({
  swipe,
  onSwipe,
  enabled = true,
  children,
}: {
  swipe: Swipe
  onSwipe: () => void
  /** Off while rows are ticked: a row only gets ticked then. */
  enabled?: boolean
  children: ReactNode
}) {
  const theme = useTheme()
  const row = useRef<SwipeableMethods>(null)
  const { label, icon: Icon, tone } = LOOKS[swipe]
  const color = tone(theme)
  return (
    <ReanimatedSwipeable
      enabled={enabled}
      friction={1.6}
      rightThreshold={WIDTH * 0.6}
      overshootRight={false}
      renderRightActions={() => (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            width: WIDTH,
            gap: 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pale(color, theme.card, theme),
          }}
        >
          <Icon size={20} color={ink(color, theme)} strokeWidth={2.4} />
          <T
            size={13}
            weight={600}
            color={ink(color, theme)}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {label}
          </T>
        </View>
      )}
      ref={row}
      onSwipeableOpen={() => {
        row.current?.close()
        onSwipe()
      }}
    >
      {children}
    </ReanimatedSwipeable>
  )
}
