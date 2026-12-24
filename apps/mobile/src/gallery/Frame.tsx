import { router } from 'expo-router'
import { ALargeSmall, ChevronLeft, Moon, Sun } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Appearance, Platform, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { RoundKey } from '#/ui/RoundKey'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TextScaleContext } from '#/ui/T'
import { toggleLargeText, useTextScale } from './look'

/** A page of the gallery: ‹, its name, dark and large text a tap away. */
export function Frame({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const scale = useTextScale()
  const back = () => {
    haptic.key()
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }
  return (
    <TextScaleContext.Provider value={scale}>
      <ScrollView
        testID={`galerie-${title}`}
        style={{ flex: 1, backgroundColor: theme.background }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 20,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 40,
          gap: 28,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <RoundKey
            kind="card"
            label="Retour"
            icon={ChevronLeft}
            onPress={back}
          />
          <T
            size={27}
            weight={600}
            accessibilityRole="header"
            numberOfLines={1}
            style={{ flex: 1 }}
          >
            {title}
          </T>
          <RoundKey
            kind={scale > 1 ? 'solid' : 'card'}
            label="Grand texte"
            icon={ALargeSmall}
            onPress={() => {
              haptic.key()
              toggleLargeText()
            }}
          />
          {Platform.OS !== 'web' && (
            <RoundKey
              kind="card"
              label={theme.dark ? 'Clair' : 'Sombre'}
              icon={theme.dark ? Sun : Moon}
              onPress={() => {
                haptic.key()
                Appearance.setColorScheme(theme.dark ? 'light' : 'dark')
              }}
            />
          )}
        </View>
        {children}
      </ScrollView>
    </TextScaleContext.Provider>
  )
}

/** A few states of one component, under its name. */
export function Shown({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <View style={{ gap: 12 }}>
      <SectionTitle>{title}</SectionTitle>
      {children}
    </View>
  )
}
