import type { ReactNode } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, {
  interpolate,
  useAnimatedStyle,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { Path, Svg } from 'react-native-svg'
import { useTheme } from '#/lib/theme'

/** The page's sheet: how round its top corners are. */
const SHEET = 26

/**
 * What the header sits on (#1838): the page's own colour while it is whole;
 * as it folds, a ground of its own from the top of the screen to its sides
 * (the owner's « pas une bulle, un élément »), the page a sheet with two
 * round corners under it. As tall as the header is on its way from `whole`
 * to `folded`.
 */
export function HeadGround({
  fold,
  whole,
  folded,
  children,
}: {
  fold: SharedValue<number>
  whole: number
  folded: number
  children: ReactNode
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const height = useAnimatedStyle(() => ({
    height: interpolate(fold.value, [0, 1], [whole, folded]),
  }))
  // Slow at both ends: a page barely moved shows nothing yet.
  const own = useAnimatedStyle(() => ({
    opacity: fold.value * fold.value * (3 - 2 * fold.value),
  }))
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        {
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 1,
          backgroundColor: theme.background,
        },
        height,
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, own]}
      >
        {/* In one piece with what the sheet's corners leave: held by its
            foot, its top goes out of the screen as the header folds. */}
        <Svg
          width={width}
          height={whole + SHEET}
          style={{ position: 'absolute', bottom: -SHEET, left: 0 }}
        >
          <Path fill={theme.head} d={ground(width, whole)} />
        </Svg>
        <View
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            height: SHEET * 2,
            borderTopLeftRadius: SHEET,
            borderTopRightRadius: SHEET,
            boxShadow: `inset 0 7px 8px -7px ${theme.headShade}`,
          }}
        />
      </Animated.View>
      {children}
    </Animated.View>
  )
}

/** `height` of ground, then what a sheet with two round corners leaves. */
function ground(width: number, height: number) {
  const foot = height + SHEET
  return [
    `M0 0H${width}V${foot}`,
    `A${SHEET} ${SHEET} 0 0 0 ${width - SHEET} ${height}`,
    `H${SHEET}`,
    `A${SHEET} ${SHEET} 0 0 0 0 ${foot}Z`,
  ].join('')
}
