import { useContext, useEffect, useRef, useState } from 'react'
import type { ComponentRef } from 'react'
import { View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { hidesName, setNamePlace, useOpening } from '#/lib/opening'
import { SurfaceContext, useTheme } from '#/lib/theme'
import { placeOf } from './place-of'
import {
  DOT_ON_I,
  DOT_RADIUS,
  NAME_A,
  NAME_I,
  NAME_P,
  NAME_BOX,
  NAME_C,
} from '@capi/shared/brand'

const BOX = `${NAME_BOX.x} ${NAME_BOX.y} ${NAME_BOX.width} ${NAME_BOX.height}`

/** As high as the picture it replaces was, for the same width. */
const HEIGHT = 513 / 1090

/** Capi's name, drawn: the letters in the text's colour, the dot in blue. */
export function Name({
  height,
  color,
}: {
  height: number
  /** One colour for all of it: the name on the welcome's blue. */
  color?: string
}) {
  const theme = useTheme()
  return (
    <Svg
      width={(height * NAME_BOX.width) / NAME_BOX.height}
      height={height}
      viewBox={BOX}
    >
      <Path d={NAME_C} fill={color ?? theme.foreground} />
      <Path d={NAME_A + NAME_P + NAME_I} fill={color ?? theme.foreground} />
      <Circle
        cx={DOT_ON_I.x}
        cy={DOT_ON_I.y}
        r={DOT_RADIUS}
        fill={color ?? theme.primary}
      />
    </Svg>
  )
}

/**
 * Capi's name at the top of a signed-out screen and on the lock. It tells
 * the opening where it is, which brings its own name there (#1529), and
 * stays unseen until then. On a blue screen it is in the type's one colour,
 * as on the welcome's blue.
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
  const theme = useTheme()
  const blue = useContext(SurfaceContext) === 'blue'
  const [owner] = useState(() => Symbol('name'))
  const box = useRef<ComponentRef<typeof View>>(null)
  useEffect(() => {
    setNamePlace(
      owner,
      async () => {
        const place = await placeOf(box.current)
        return place && { ...place, blue }
      },
      front,
    )
    return () => setNamePlace(owner, null)
  }, [owner, front, blue])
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
      <Name
        height={width * HEIGHT}
        color={blue ? theme.foreground : undefined}
      />
    </View>
  )
}
