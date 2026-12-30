import { Eye } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import {
  SafeAreaInsetsContext,
  useSafeAreaInsets,
} from 'react-native-safe-area-context'
import { setLookingAtExample } from '#/lib/example'
import { leaveExample } from '#/lib/example-visit'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

const BAND = 48
const EDGE = 6
/** The band's key: a 36-point pill in a 44-point touch. */
const KEY = 36

/**
 * The mark of « Voir un exemple » on every screen (#1538, the owner's
 * « Cadre bleu », 2026-12-30, as on the website): Capi sits in the
 * welcome's blue, a band above it saying « Exemple » with the way out,
 * « Mettre mes chiffres », and a blue edge around the pages. The pages
 * below have no status bar to avoid.
 */
export function ExampleFrame({
  on,
  children,
}: {
  on: boolean
  children: ReactNode
}) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [leaving, setLeaving] = useState(false)
  // Told before the pages below read anything.
  setLookingAtExample(on)
  if (!on) return children
  return (
    <View style={{ flex: 1, backgroundColor: theme.primary }}>
      <View
        style={{
          height: insets.top + BAND,
          paddingTop: insets.top,
          paddingLeft: 18,
          paddingRight: 10,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Eye size={20} color={theme.onPrimary} />
          <T size={17} weight={600} color={theme.onPrimary}>
            Exemple
          </T>
        </View>
        <Press
          disabled={leaving}
          accessibilityLabel="Mettre mes chiffres"
          accessibilityState={{ busy: leaving }}
          onPress={() => {
            haptic.choice()
            setLeaving(true)
            void leaveExample().finally(() => setLeaving(false))
          }}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <View
            style={{
              height: KEY,
              borderRadius: KEY / 2,
              paddingHorizontal: 14,
              justifyContent: 'center',
              backgroundColor: theme.onPrimary,
              opacity: leaving ? 0.6 : 1,
            }}
          >
            <T size={15} weight={600} color={theme.primary}>
              Mettre mes chiffres
            </T>
          </View>
        </Press>
      </View>
      <SafeAreaInsetsContext.Provider
        value={{
          ...insets,
          top: 0,
          bottom: Math.max(insets.bottom - EDGE, 0),
        }}
      >
        <View
          style={{
            flex: 1,
            marginHorizontal: EDGE,
            marginBottom: EDGE,
            // Rounder at the foot, beside the iPhone's own corners.
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            borderBottomLeftRadius: 40,
            borderBottomRightRadius: 40,
            overflow: 'hidden',
            backgroundColor: theme.background,
          }}
        >
          {children}
        </View>
      </SafeAreaInsetsContext.Provider>
    </View>
  )
}
