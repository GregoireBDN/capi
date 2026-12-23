import { useEffect, useSyncExternalStore } from 'react'
import { View } from 'react-native'
import Animated, { FadeOutDown, SlideInDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../lib/theme'
import { Press } from './Press'
import { T } from './T'

interface Message {
  text: string
  action?: { label: string; run: () => void }
}

let shown: Message | null = null
const listeners = new Set<() => void>()

export function toast(message: Message | null) {
  shown = message
  listeners.forEach((listener) => listener())
}

const SHOWN_MS = 6_000

/** What was just done, with its undo, above the bottom key. */
export function Toaster() {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  const message = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => shown,
  )
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => toast(null), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [message])
  if (!message) return null
  return (
    <Animated.View
      key={message.text}
      entering={SlideInDown.springify().mass(0.6).stiffness(220).damping(24)}
      exiting={FadeOutDown.duration(160)}
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: 16,
        right: 16,
        bottom: Math.max(bottom, 16) + 84,
      }}
    >
      <View
        style={{
          minHeight: 56,
          paddingLeft: 18,
          paddingRight: 8,
          borderRadius: 28,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          backgroundColor: theme.card,
          boxShadow: theme.floating,
        }}
      >
        <T size={16} weight={500} style={{ flex: 1 }} numberOfLines={2}>
          {message.text}
        </T>
        {message.action && (
          <Press
            onPress={() => {
              message.action?.run()
              toast(null)
            }}
            style={{
              height: 44,
              paddingHorizontal: 12,
              justifyContent: 'center',
            }}
          >
            <T size={16} weight={600} color={theme.primary}>
              {message.action.label}
            </T>
          </Press>
        )}
      </View>
    </Animated.View>
  )
}
