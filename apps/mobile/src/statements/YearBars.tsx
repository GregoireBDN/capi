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
import { adjustable, useFinger } from '#/ui/use-finger'

/** A bar's height: a foot always seen, then its share. */
const BAR = { foot: 8, grows: 100 }

/**
 * The year on the card of Relevés (the owner's « L'année dans la carte »,
 * #1650), the web's own: a bar per month, as tall as it has operations. The
 * card's big figure follows a finger along them, or a tap (« Le grand
 * chiffre change »). `onChoose` must keep its identity between renders.
 */
export function YearBars({
  bars,
  chosen,
  onChoose,
  onLetGo,
}: {
  bars: readonly YearBar[]
  /** The month touched, null at rest. */
  chosen: number | null
  onChoose: (index: number) => void
  onLetGo: () => void
}) {
  const theme = useTheme()
  const [width, setWidth] = useState(0)
  const count = bars.length
  const shown = Math.min(chosen ?? firstShownBar(bars), count - 1)
  const { operations, words } = bars[shown]
  const at = useCallback((x: number) => barAt(x, width, count), [width, count])
  const finger = useFinger(at, (index) => {
    if (index === null) onLetGo()
    else onChoose(index)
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
            onChoose(at(event.x))
            onLetGo()
          }),
      ),
    [finger, at, onChoose, onLetGo],
  )
  return (
    <GestureDetector gesture={gesture}>
      <View
        collapsable={false}
        {...adjustable(shown, count, onChoose)}
        accessibilityLabel="Opérations par mois"
        accessibilityValue={{ text: `${operations} ${words}` }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{ marginTop: 26 }}
      >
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
