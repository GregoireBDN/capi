import type { ReactNode } from 'react'
import { View } from 'react-native'
import {
  initialWindowMetrics,
  SafeAreaInsetsContext,
  useSafeAreaInsets,
} from 'react-native-safe-area-context'
import { ORIGIN } from '#/lib/api-client'
import { serverMark } from '#/lib/server'
import { T } from '#/ui/T'

/** Null on the real data, which needs no mark. */
export const SERVER = serverMark(ORIGIN)

const HEIGHT = 20
/** How far down the screen the strip pushes the pages. */
export const STRIP = SERVER
  ? (initialWindowMetrics?.insets.top ?? 0) + HEIGHT
  : 0

/**
 * The strip across the top that names a server other than production, up to
 * the edge of the screen. The pages below it have no status bar to avoid.
 */
export function ServerStrip({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets()
  if (!SERVER) return children
  return (
    <View style={{ flex: 1 }}>
      <View
        style={{
          height: insets.top + HEIGHT,
          paddingTop: insets.top,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: SERVER.color,
        }}
      >
        <T
          size={12}
          weight={700}
          color="#ffffff"
          allowFontScaling={false}
          style={{ letterSpacing: 1 }}
        >
          {SERVER.label.toUpperCase()}
        </T>
      </View>
      <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
        <View style={{ flex: 1 }}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  )
}
