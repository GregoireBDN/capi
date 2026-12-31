import {
  PRIVACY_ART,
  PRIVACY_ART_BOX,
  PRIVACY_ART_MS,
} from '@capi/shared/privacy-art'
import type { ArtPart, ArtShape, PrivacyArt } from '@capi/shared/privacy-art'
import type { PrivacyCardId } from '@capi/shared/privacy'
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'

const { width: BOX, height: TALL } = PRIVACY_ART_BOX
const ARRIVES = {
  duration: PRIVACY_ART_MS,
  easing: Easing.bezier(0.22, 1, 0.36, 1),
}

function Shape({ shape, art }: { shape: ArtShape; art: PrivacyArt }) {
  const { d, paint, opacity, line, at } = shape
  const color = paint === 'main' ? '#ffffff' : art[paint]
  return (
    <Path
      d={d}
      transform={at}
      opacity={opacity}
      fill={line ? 'none' : color}
      stroke={line ? color : 'none'}
      strokeWidth={line}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  )
}

/** Shapes that go to their place together, `size` wide. */
function Part({
  part,
  art,
  size,
  seen,
}: {
  part: ArtPart
  art: PrivacyArt
  size: number
  seen: boolean
}) {
  const still = useReducedMotion()
  const there = useSharedValue(still ? 1 : 0)
  useEffect(() => {
    if (seen && !still) there.value = withTiming(1, ARRIVES)
  }, [seen, still, there])
  const { x = 0, y = 0, turn = 0 } = part.from ?? {}
  const scale = size / BOX
  const moved = useAnimatedStyle(() => {
    const left = 1 - there.value
    return {
      transform: [
        { translateX: x * scale * left },
        { translateY: y * scale * left },
        { rotate: `${turn * left}deg` },
      ],
    }
  })
  return (
    <Animated.View style={[StyleSheet.absoluteFill, moved]}>
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${BOX} ${TALL}`}
        style={{ overflow: 'visible' }}
      >
        {part.shapes.map((shape) => (
          <Shape key={shape.d} shape={shape} art={art} />
        ))}
      </Svg>
    </Animated.View>
  )
}

/**
 * A card's drawing (#1855), the web's own (`@capi/shared/privacy-art`): its
 * parts go to their place once the card is `seen`.
 */
export function PrivacyArtwork({
  id,
  size,
  seen,
}: {
  id: PrivacyCardId
  size: number
  seen: boolean
}) {
  const art = PRIVACY_ART[id]
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: 'absolute',
        top: 18,
        left: 0,
        width: size,
        height: (size * TALL) / BOX,
      }}
    >
      {art.parts.map((part, index) => (
        <Part key={index} part={part} art={art} size={size} seen={seen} />
      ))}
    </View>
  )
}
