import { useRef } from 'react'
import type { ComponentRef } from 'react'
import { ScrollView } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { PANEL_ROOM } from './PanelTop'
import { Press } from './Press'
import { T, TIGHT_TEXT } from './T'

const HIGH = 44

/**
 * The years side by side, the one shown big in ink, the others smaller in
 * pale blue (the owner's « Les années en ligne », 2026-12-31, instead of
 * the ‹ › « pas dingues »): one touch goes to any of them. Past what the
 * width holds, the line slides, the year shown in its middle.
 */
export function YearLine({
  year,
  first,
  last,
  onChange,
}: {
  year: number
  /** The first and the last year one can choose. */
  first: number
  last: number
  onChange: (year: number) => void
}) {
  const line = useRef<ComponentRef<typeof ScrollView>>(null)
  const wide = useRef(0)
  const place = useRef({ x: 0, width: 0 })
  const middle = () =>
    line.current?.scrollTo({
      x: place.current.x - (wide.current - place.current.width) / 2,
      animated: false,
    })
  return (
    <ScrollView
      ref={line}
      horizontal
      alwaysBounceHorizontal={false}
      showsHorizontalScrollIndicator={false}
      onLayout={({ nativeEvent }) => {
        wide.current = nativeEvent.layout.width
        middle()
      }}
      onContentSizeChange={middle}
      // Out to the panel's edges: a year is cut by them, never in the middle.
      style={{ marginHorizontal: -PANEL_ROOM.padding }}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: 'center',
        paddingHorizontal: PANEL_ROOM.padding,
      }}
    >
      {Array.from(
        { length: last - first + 1 },
        (_, index) => first + index,
      ).map((one) => (
        <Year
          key={one}
          year={one}
          shown={one === year}
          onPlace={(own) => {
            place.current = own
            middle()
          }}
          onPress={() => onChange(one)}
        />
      ))}
    </ScrollView>
  )
}

function Year({
  year,
  shown,
  onPlace,
  onPress,
}: {
  year: number
  shown: boolean
  /** Where the year shown stands in the line. */
  onPlace: (place: { x: number; width: number }) => void
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      sink={0.95}
      accessibilityLabel={String(year)}
      accessibilityState={{ selected: shown }}
      onLayout={
        shown ? ({ nativeEvent }) => onPlace(nativeEvent.layout) : undefined
      }
      onPress={() => {
        haptic.key()
        onPress()
      }}
      style={{
        height: HIGH,
        paddingHorizontal: 11,
        justifyContent: 'flex-end',
        opacity: shown ? 1 : 0.7,
      }}
    >
      <T
        size={shown ? 40 : 26}
        weight="figure"
        tabular
        maxFontSizeMultiplier={TIGHT_TEXT}
        color={shown ? undefined : theme.primary}
        // One foot for both sizes.
        style={{ lineHeight: shown ? 44 : 32 }}
      >
        {String(year)}
      </T>
    </Press>
  )
}
