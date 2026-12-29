import {
  barAt,
  firstShownBar,
  YEAR_BAR_TINT,
} from '@capi/shared/statement-year'
import type { YearBar } from '@capi/shared/statement-year'
import { useCallback, useMemo, useState } from 'react'
import { View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'
import { adjustable, useFinger } from '#/ui/use-finger'

/** A bar's height: a foot always seen, then its share. */
const BAR = { foot: 8, grows: 100 }

/**
 * The year on the card of Relevés (the owner's « L'année dans la carte »,
 * #1650), the web's own: a bar per month, as tall as it has operations. A
 * finger along them, or a tap, names the month and its count, which stay.
 */
export function YearBars({ bars }: { bars: readonly YearBar[] }) {
  const theme = useTheme()
  const [width, setWidth] = useState(0)
  const [chosen, setChosen] = useState<number | null>(null)
  const count = bars.length
  const shown = Math.min(chosen ?? firstShownBar(bars), count - 1)
  const { name, count: words } = bars[shown]
  const at = useCallback((x: number) => barAt(x, width, count), [width, count])
  // Let go, the last month touched stays.
  const finger = useFinger(at, (index) => {
    if (index !== null) setChosen(index)
  })
  const gesture = useMemo(
    () =>
      Gesture.Race(
        finger,
        Gesture.Tap()
          .runOnJS(true)
          .onEnd((event, done) => {
            if (!done) return
            haptic.choice()
            setChosen(at(event.x))
          }),
      ),
    [finger, at],
  )
  /** The bubble slides with its bar and never leaves the card. */
  const along = (shown / Math.max(1, count - 1)) * 100
  return (
    <GestureDetector gesture={gesture}>
      <View
        collapsable={false}
        {...adjustable(shown, count, setChosen)}
        accessibilityLabel="Opérations par mois"
        accessibilityValue={{ text: `${name}, ${words}` }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{ marginTop: 12 }}
      >
        <View style={{ height: 44, flexDirection: 'row' }}>
          <View style={{ flex: along }} />
          <View
            style={{
              height: 34,
              gap: 7,
              paddingHorizontal: 14,
              borderRadius: 17,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: theme.card,
              boxShadow: theme.shadow,
            }}
          >
            <T size={16} weight={600} maxFontSizeMultiplier={TIGHT_TEXT}>
              {name}
            </T>
            <T size={16} color={theme.muted} maxFontSizeMultiplier={TIGHT_TEXT}>
              {words}
            </T>
          </View>
          <View style={{ flex: 100 - along }} />
        </View>
        <View
          style={{
            height: BAR.foot + BAR.grows,
            gap: 6,
            flexDirection: 'row',
            alignItems: 'flex-end',
          }}
        >
          {bars.map(({ month, share }, index) => (
            <View
              key={month}
              style={{
                flex: 1,
                height: BAR.foot + share * BAR.grows,
                borderTopLeftRadius: 9,
                borderTopRightRadius: 9,
                backgroundColor:
                  index === shown
                    ? theme.primary
                    : mix(theme.primary, theme.card, YEAR_BAR_TINT / 100),
              }}
            />
          ))}
        </View>
      </View>
    </GestureDetector>
  )
}
