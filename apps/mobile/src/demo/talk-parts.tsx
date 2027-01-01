import { DEMO_LETTER_MS } from '@capi/shared/guided-demo-words'
import { ArrowUp, Search } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { useTheme } from '#/lib/theme'
import { Unfold } from './motion'
import { S, Spot } from './parts'
import { useStage } from './use-stage'

/** The colours of a conversation: Capi's own, or the assistant's. */
export interface Talking {
  field: string
  text: string
  soft: string
  key: string
  onKey: string
}

/** The words being typed, one letter after the other. */
function Typed({
  text,
  color,
  long,
}: {
  text: string
  color: string
  long: boolean
}) {
  const [length, setLength] = useState(0)
  useEffect(() => {
    if (length >= text.length) return
    const timer = setTimeout(() => setLength(length + 1), DEMO_LETTER_MS)
    return () => clearTimeout(timer)
  }, [length, text])
  return (
    <S size={17} color={color} numberOfLines={long ? undefined : 1}>
      {text.slice(0, length)}|
    </S>
  )
}

/**
 * The field of a conversation: what is typed in it, and its arrow. The
 * assistant's grows with a long request.
 */
export function Field({
  empty,
  colors,
  raised = false,
}: {
  empty: string
  colors: Talking
  /** Capi's: white, with its magnifier. */
  raised?: boolean
}) {
  const theme = useTheme()
  const { scene } = useStage()
  return (
    <View
      style={{
        minHeight: 56,
        borderRadius: 28,
        paddingLeft: 18,
        paddingRight: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: colors.field,
        boxShadow: raised ? theme.shadow : undefined,
      }}
    >
      {raised && <Search size={22} color={colors.key} />}
      <View style={{ flex: 1, paddingVertical: 8 }}>
        {scene.typed === null ? (
          <S size={17} color={colors.soft}>
            {empty}
          </S>
        ) : (
          <Typed
            key={scene.typed}
            text={scene.typed}
            color={colors.text}
            long={!raised}
          />
        )}
      </View>
      <Spot
        name="send"
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          alignSelf: 'flex-end',
          marginBottom: 8,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.key,
        }}
      >
        <ArrowUp size={22} color={colors.onKey} />
      </Spot>
    </View>
  )
}

/** Bubbles one under the other, the last ones always seen. */
export const Bubbles = ({ children }: { children: ReactNode }) => (
  <View
    style={{
      flex: 1,
      overflow: 'hidden',
      justifyContent: 'flex-end',
      paddingBottom: 14,
      // Room for the cards' shadows, which the edge would cut.
      marginHorizontal: -18,
      paddingHorizontal: 18,
    }}
  >
    {children}
  </View>
)

/** A bubble that makes its own room as it comes. */
export function Coming({ children }: { children: ReactNode }) {
  return (
    <Unfold open>
      <View style={{ paddingTop: 14 }}>{children}</View>
    </Unfold>
  )
}

/** What was typed, on the right. */
export function Mine({
  fill,
  color,
  children,
}: {
  fill: string
  color: string
  children: string
}) {
  return (
    <View
      style={{
        alignSelf: 'flex-end',
        maxWidth: '86%',
        borderRadius: 22,
        borderBottomRightRadius: 6,
        paddingHorizontal: 16,
        paddingVertical: 10,
        backgroundColor: fill,
      }}
    >
      <S size={17} color={color}>
        {children}
      </S>
    </View>
  )
}

/** An answer on its way. */
export const Dots = ({ color }: { color: string }) => (
  <View style={{ flexDirection: 'row', gap: 5, paddingVertical: 4 }}>
    {[0, 1, 2].map((at) => (
      <Dot key={at} at={at} color={color} />
    ))}
  </View>
)

function Dot({ at, color }: { at: number; color: string }) {
  const still = useReducedMotion()
  const seen = useSharedValue(still ? 1 : 0.25)
  useEffect(() => {
    if (still) return
    seen.value = withDelay(
      at * 160,
      withRepeat(withTiming(1, { duration: 1000 }), -1, true),
    )
  }, [at, still, seen])
  const shown = useAnimatedStyle(() => ({ opacity: seen.value }))
  return (
    <Animated.View
      style={[
        { width: 8, height: 8, borderRadius: 4, backgroundColor: color },
        shown,
      ]}
    />
  )
}
