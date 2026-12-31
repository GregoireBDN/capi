import type { DotScene } from '@capi/shared/tester-dot'
import type { ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import Animated from 'react-native-reanimated'
import type { SharedValue, useAnimatedStyle } from 'react-native-reanimated'
import Svg, { G } from 'react-native-svg'

export type Scene = SharedValue<DotScene>

/** Where the scene's room falls in the room given: as large as fits, centred. */
export interface Fit {
  scale: number
  left: number
  top: number
  width: number
  height: number
}

/** A part drawn over the whole room, in the scene's own figures. */
export function Layer({
  fit,
  style,
  children,
}: {
  fit: Fit
  style: ReturnType<typeof useAnimatedStyle>
  children: ReactNode
}) {
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={fit.width} height={fit.height}>
        <G transform={`translate(${fit.left} ${fit.top}) scale(${fit.scale})`}>
          {children}
        </G>
      </Svg>
    </Animated.View>
  )
}
