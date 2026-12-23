import { useCallback, useState } from 'react'
import { View } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import { barScale, columnAt } from '#/lib/chart'
import { useTheme } from '#/lib/theme'
import { Hatch } from './Hatch'
import { T } from './T'
import { adjustable, useFinger } from './use-finger'

const HEIGHT = 130
/** Below it a bar with something in it would not be seen. */
const LEAST = 4

export interface BarColumn {
  key: string
  /** Under the bar: « Déc ». */
  short: string
  /** Read by VoiceOver: « Décembre 2026, 1 240 € ». */
  label: string
  /** Side by side, negatives under the line. */
  bars: { cents: number; color: string }[]
  /** Not over yet: hatched. */
  unfinished?: boolean
}

/** Amounts a month as bars; a finger along them marks the month. */
export function TouchBars({
  label,
  columns,
  active,
  onActive,
}: {
  label: string
  columns: BarColumn[]
  active: number | null
  onActive: (index: number | null) => void
}) {
  const theme = useTheme()
  const [width, setWidth] = useState(0)
  const count = columns.length
  const at = useCallback(
    (x: number) => columnAt(x, count, width),
    [count, width],
  )
  const gesture = useFinger(at, onActive)
  const scale = barScale(
    columns.flatMap(({ bars }) => bars.map(({ cents }) => cents)),
    HEIGHT,
  )
  const shown = Math.min(active ?? count - 1, count - 1)
  // Twelve names do not fit on the narrowest phone: every other one then.
  const every = width / count < 34 ? 2 : 1
  return (
    <GestureDetector gesture={gesture}>
      <View
        collapsable={false}
        {...adjustable(shown, count, onActive)}
        accessibilityLabel={label}
        accessibilityValue={{ text: columns[shown]?.label }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{ flexDirection: 'row' }}
      >
        {columns.map((column, index) => {
          const faint = active !== null && index !== active
          const named =
            index === active ||
            (active === null && (count - 1 - index) % every === 0)
          return (
            <View key={column.key} style={{ flex: 1, gap: 6 }}>
              <View
                style={{
                  height: HEIGHT,
                  flexDirection: 'row',
                  justifyContent: 'center',
                  gap: 2,
                  opacity: faint ? 0.35 : 1,
                }}
              >
                {column.bars.map(({ cents, color }, i) => {
                  const { top, height } = scale.bar(cents)
                  const tall = cents === 0 ? 0 : Math.max(height, LEAST)
                  return (
                    <View
                      key={i}
                      style={{
                        width: `${column.bars.length > 1 ? 36 : 62}%`,
                        maxWidth: 26,
                        height: tall,
                        marginTop: cents < 0 ? top : top + height - tall,
                        borderRadius: 6,
                        overflow: 'hidden',
                        backgroundColor: column.unfinished
                          ? theme.track
                          : color,
                      }}
                    >
                      {column.unfinished && (
                        <Hatch color={color} height={HEIGHT} />
                      )}
                    </View>
                  )
                })}
              </View>
              <View style={{ alignItems: 'center' }}>
                {/* Wider than its column when it must: never cut. */}
                <T
                  size={14}
                  weight={index === active ? 700 : 500}
                  color={index === active ? theme.primary : theme.muted}
                  numberOfLines={1}
                  style={{ width: 48, maxWidth: 48, textAlign: 'center' }}
                >
                  {named ? column.short : ' '}
                </T>
              </View>
            </View>
          )
        })}
      </View>
    </GestureDetector>
  )
}
