import { useEffect, useRef, useState } from 'react'
import type { ComponentRef } from 'react'
import { View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { hidesName, setNamePlace, useOpening } from '#/lib/opening'
import { useTheme } from '#/lib/theme'
import { DOT_ON_I, DOT_RADIUS, NAME_API, NAME_BOX, NAME_C } from './brand'

const BOX = `${NAME_BOX.x} ${NAME_BOX.y} ${NAME_BOX.width} ${NAME_BOX.height}`

/** As high as the picture it replaces was, for the same width. */
const HEIGHT = 513 / 1090

/** Capi's name, drawn: the letters in the text's colour, the dot in blue. */
export function Name({ height }: { height: number }) {
  const theme = useTheme()
  return (
    <Svg
      width={(height * NAME_BOX.width) / NAME_BOX.height}
      height={height}
      viewBox={BOX}
    >
      <Path d={NAME_C} fill={theme.foreground} />
      <Path d={NAME_API} fill={theme.foreground} />
      <Circle
        cx={DOT_ON_I.x}
        cy={DOT_ON_I.y}
        r={DOT_RADIUS}
        fill={theme.primary}
      />
    </Svg>
  )
}

/**
 * Capi's name at the top of a signed-out screen and on the lock. It tells
 * the opening where it is, which brings its own name there (#1529), and
 * stays unseen until then.
 */
export function Wordmark({
  width = 150,
  front = false,
}: {
  width?: number
  /** Over the pages: the lock's name is the one the opening goes to. */
  front?: boolean
}) {
  const opening = useOpening()
  const [owner] = useState(() => Symbol('name'))
  const box = useRef<ComponentRef<typeof View>>(null)
  useEffect(() => {
    setNamePlace(
      owner,
      (found) =>
        box.current
          ? box.current.measureInWindow((x, y, w, h) =>
              found({ x, y, width: w, height: h }),
            )
          : found(null),
      front,
    )
    return () => setNamePlace(owner, null)
  }, [owner, front])
  return (
    <View
      ref={box}
      // Kept by the phone as one view, so that it can be measured.
      collapsable={false}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Capi"
      style={{
        width,
        height: width * HEIGHT,
        alignItems: 'center',
        opacity: hidesName(opening) ? 0 : 1,
      }}
    >
      <Name height={width * HEIGHT} />
    </View>
  )
}
