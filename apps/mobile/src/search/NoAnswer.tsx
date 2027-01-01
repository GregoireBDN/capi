import { useEffect } from 'react'
import { View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import { Said } from './AnswerBubble'

/** An answer on its way: three dots, once it takes a moment. */
export function Waiting() {
  return (
    <Said delay={300}>
      <View
        accessible
        accessibilityLabel="Un instant"
        style={{ flexDirection: 'row', gap: 5, paddingVertical: 5 }}
      >
        {[0, 1, 2].map((at) => (
          <Dot key={at} at={at} />
        ))}
      </View>
    </Said>
  )
}

/** The API could not be asked. */
export function NoAnswer({ onRetry }: { onRetry: () => void }) {
  return (
    <Said>
      <T size={17} weight={600}>
        Pas de réponse.
      </T>
      <TextLink label="Réessayer" onPress={onRetry} />
    </Said>
  )
}

function Dot({ at }: { at: number }) {
  const theme = useTheme()
  const light = useSharedValue(0.25)
  useEffect(() => {
    light.value = withDelay(
      at * 160,
      withRepeat(withTiming(1, { duration: 700 }), -1, true),
    )
  }, [at, light])
  const pulse = useAnimatedStyle(() => ({ opacity: light.value }))
  return (
    <Animated.View
      style={[
        { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.muted },
        pulse,
      ]}
    />
  )
}
