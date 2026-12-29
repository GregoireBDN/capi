import { useEffect, useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
} from 'react-native-reanimated'
import {
  MOSAIC_BEAT_MS,
  MOSAIC_EDGE,
  MOSAIC_ROW,
  MOSAIC_TITLE,
  mosaicRows,
} from '@capi/shared/ask-mosaic'
import type { MosaicTile } from '@capi/shared/ask-mosaic'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { Drawing } from './drawings'
import { useArrival } from './use-arrival'

const GAP = 10
const LINE = 1.02
/** Before a drawing starts, its tile is there. */
const WAIT = 450

const POSTERS = {
  orange: 'posterOrange',
  yellow: 'posterYellow',
  violet: 'posterViolet',
  blue: 'posterBlue',
  green: 'posterGreen',
  pink: 'posterPink',
} as const

/** One tile after the other draws itself again: how many times each did. */
function useBeat(tiles: number): (at: number) => number {
  const still = useReducedMotion()
  const [beat, setBeat] = useState(0)
  useEffect(() => {
    if (still) return
    const timer = setInterval(() => setBeat((now) => now + 1), MOSAIC_BEAT_MS)
    return () => clearInterval(timer)
  }, [still])
  return (at) => Math.floor((beat + tiles - 1 - at) / tiles)
}

/**
 * What can be asked, before the first question (#1670, the owner's « La
 * mosaïque », 2026-12-29), the web's own: a tap asks.
 */
export function Mosaic({ onAsk }: { onAsk: (question: string) => void }) {
  const [width, setWidth] = useState(0)
  const rows = mosaicRows(useModules())
  const tiles = rows.flatMap((row) => row.tiles)
  const drawn = useBeat(tiles.length)
  const { share, min, max } = MOSAIC_ROW
  const least = Math.min(max, Math.max(min, width * share))
  return (
    <View
      accessibilityLabel={MOSAIC_TITLE}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={{ flexGrow: 1, gap: GAP }}
    >
      {width > 0 &&
        rows.map((row) => (
          <View
            key={row.tiles[0].page}
            style={{
              flexGrow: row.height,
              flexBasis: row.height * least,
              flexDirection: 'row',
              gap: GAP,
            }}
          >
            {row.tiles.map((tile) => {
              const at = tiles.indexOf(tile)
              return (
                <Tile
                  key={tile.page}
                  tile={tile}
                  at={at}
                  drawn={drawn(at)}
                  across={width}
                  onAsk={onAsk}
                />
              )
            })}
          </View>
        ))}
    </View>
  )
}

function Tile({
  tile: { question, label, tone, drawing, wide },
  at,
  drawn,
  across,
  onAsk,
}: {
  tile: MosaicTile
  at: number
  /** How many times it drew itself again. */
  drawn: number
  /** The mosaic's width. */
  across: number
  onAsk: (question: string) => void
}) {
  const theme = useTheme()
  const [height, setHeight] = useState(0)
  const come = useArrival(120 + at * 70)
  const spring = useAnimatedStyle(() => {
    const left = 1 - come.value
    return {
      opacity: Math.min(1, come.value * 2),
      transform: [
        { translateY: left * 60 },
        { scale: 1 - left * 0.3 },
        { rotate: `${left * (at % 2 ? 5 : -5)}deg` },
      ],
    }
  })
  const color = tone === 'yellow' ? theme.posterInk : theme.posterForeground
  const ground = theme[POSTERS[tone]]
  const size =
    at === 0 ? Math.min(35, across * 0.096) : Math.min(27, across * 0.074)
  const { fontScale } = useWindowDimensions()
  const words =
    MOSAIC_EDGE.y +
    label.split('\n').length * size * LINE * Math.min(fontScale, TIGHT_TEXT)
  return (
    <Animated.View style={[{ flex: 1 }, spring]}>
      <Press
        accessibilityLabel={question}
        onPress={() => {
          haptic.choice()
          onAsk(question)
        }}
        onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
        style={{
          flex: 1,
          borderRadius: 26,
          overflow: 'hidden',
          paddingHorizontal: MOSAIC_EDGE.x,
          paddingVertical: MOSAIC_EDGE.y,
          // A low tile over the whole width: its words in the middle.
          justifyContent: wide && at > 0 ? 'center' : 'flex-start',
          backgroundColor: ground,
        }}
      >
        {height > 0 && (
          <Drawing
            // Drawn anew, at once, when its turn comes.
            key={drawn}
            of={drawing}
            wide={wide}
            color={color}
            ground={ground}
            width={wide ? across : (across - GAP) / 2}
            room={height - words}
            wait={drawn > 0 ? 0 : WAIT}
          />
        )}
        <T
          size={size}
          weight="figure"
          color={color}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ lineHeight: size * LINE }}
        >
          {label}
        </T>
      </Press>
    </Animated.View>
  )
}
