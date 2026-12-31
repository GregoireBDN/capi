import type { DuoBar } from '@capi/shared/figure-bar'
import { useState } from 'react'
import { View } from 'react-native'
import { textOn, useTheme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'

const HEIGHT = 36
const RADIUS = 13
const TEXT = 16.5
const PADDING = 11
/** A character's width at most, in em: the words always hold. */
const CHARACTER = 0.55

const roomOf = (text: string) =>
  text ? text.length * TEXT * CHARACTER + 2 * PADDING : 0

/**
 * A shared line's bar in a row (#1814): the same tall bar as an own budget,
 * « Toi 416 € » then « Alex 381 € » in their colours and what is left at its
 * end, so no legend is needed under it. The row around it says the figures
 * to VoiceOver. The web's `DuoRowBar`.
 */
export function DuoRowBar({ bar: { parts, rest, restSize } }: { bar: DuoBar }) {
  const theme = useTheme()
  const [width, setWidth] = useState(0)
  const colors = { me: theme.chart1, partner: theme.chart7 }
  const asked =
    parts.reduce((sum, part) => sum + roomOf(part.text), 0) + roomOf(rest)
  // Smaller only when the words do not all hold, on a narrow phone.
  const shrink = width > 0 ? Math.min(1, width / Math.max(asked, 1)) : 1
  const words = { size: TEXT * shrink, weight: 600, tabular: true } as const
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{
        height: HEIGHT,
        borderRadius: RADIUS,
        overflow: 'hidden',
        flexDirection: 'row',
        backgroundColor: theme.track,
      }}
    >
      {parts.map((part, index) => {
        const first = index === 0 ? RADIUS : 0
        const last = index === parts.length - 1 ? RADIUS : 0
        return (
          <View
            key={part.key}
            style={{
              flexGrow: part.size,
              flexBasis: 0,
              minWidth: roomOf(part.text) * shrink,
              paddingHorizontal: PADDING * shrink,
              justifyContent: 'center',
              borderTopLeftRadius: first,
              borderBottomLeftRadius: first,
              borderTopRightRadius: last,
              borderBottomRightRadius: last,
              backgroundColor: colors[part.key],
            }}
          >
            <T
              {...words}
              color={textOn(colors[part.key], theme)}
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {part.text}
            </T>
          </View>
        )
      })}
      {restSize > 0 && (
        <View
          style={{
            flexGrow: restSize,
            flexBasis: 0,
            minWidth: roomOf(rest) * shrink,
            paddingHorizontal: PADDING * shrink,
            justifyContent: 'center',
            alignItems: 'flex-end',
          }}
        >
          <T
            {...words}
            color={theme.muted}
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {rest}
          </T>
        </View>
      )}
    </View>
  )
}
