import wordmark from '../../assets/brand/wordmark.png'
import wordmarkDark from '../../assets/brand/wordmark-dark.png'
import { useEffect, useId, useRef, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { Image, KeyboardAvoidingView, ScrollView, View } from 'react-native'
import type { ViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg'
import { useTheme } from '#/lib/theme'
import { openingWord, placeOf, wordPlace } from '#/nav/opening/place'
import { STRIP } from '#/nav/ServerStrip'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'

const WIDEST = 440

export function Wordmark({ width = 124 }: { width?: number }) {
  const theme = useTheme()
  return (
    <Image
      source={theme.dark ? wordmarkDark : wordmark}
      accessibilityLabel="Capi"
      // The mark's own shape (`apps/web/public/brand/capi-nom.svg`).
      style={{ width, height: width * (958 / 1558) }}
    />
  )
}

/** The two soft lights behind the signed-out screens, as on the web (#543). */
export function Lights() {
  // One name each: a browser would take another screen's, hidden.
  const id = useId()
  const theme = useTheme()
  return (
    <Svg
      style={{ position: 'absolute', inset: 0 }}
      width="100%"
      height="100%"
      viewBox="0 0 100 200"
      preserveAspectRatio="none"
    >
      <Defs>
        <RadialGradient id={`${id}blue`}>
          <Stop offset="0" stopColor={theme.primary} stopOpacity={0.3} />
          <Stop offset="1" stopColor={theme.primary} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id={`${id}sky`}>
          <Stop offset="0" stopColor="#7dd3fc" stopOpacity={0.35} />
          <Stop offset="1" stopColor="#7dd3fc" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx="18" cy="30" rx="95" ry="75" fill={`url(#${id}blue)`} />
      <Ellipse cx="90" cy="175" rx="85" ry="70" fill={`url(#${id}sky)`} />
    </Svg>
  )
}

/**
 * A signed-out screen, the owner's « A · Carte de verre » (#543): the name,
 * one card, quiet links under it. It rises with the keyboard.
 */
export function AuthFrame({
  title,
  children,
  foot,
}: {
  title?: string
  children: ReactNode
  /** Under the card: quiet buttons. */
  foot?: ReactNode
}) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  // The opening's word comes to rest on this one.
  const name = useRef<ViewInstance>(null)
  const tellPlace = () => placeOf(name.current, wordPlace.set)
  useEffect(() => () => wordPlace.set(null), [])
  const arriving = useSyncExternalStore(openingWord.subscribe, openingWord.get)
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Lights />
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={STRIP}
        style={{ flex: 1 }}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            alignSelf: 'center',
            width: '100%',
            maxWidth: WIDEST,
            justifyContent: 'center',
            gap: 22,
            padding: 20,
            paddingTop: insets.top + 20,
            paddingBottom: insets.bottom + 20,
          }}
        >
          <View style={{ alignItems: 'center' }}>
            <View
              ref={name}
              onLayout={tellPlace}
              style={{ opacity: arriving ? 0 : 1 }}
            >
              <Wordmark />
            </View>
          </View>
          <Card style={{ padding: 18, gap: 14 }}>
            {title && (
              <T
                size={22}
                weight={600}
                accessibilityRole="header"
                style={{ textAlign: 'center' }}
              >
                {title}
              </T>
            )}
            {children}
          </Card>
          {foot && <View style={{ gap: 4 }}>{foot}</View>}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

/** Why it did not pass, in the card. */
export function Failure({ children }: { children: string | null }) {
  const theme = useTheme()
  if (!children) return null
  return (
    <T
      size={16}
      weight={500}
      color={theme.destructive}
      accessibilityRole="alert"
      style={{ textAlign: 'center' }}
    >
      {children}
    </T>
  )
}
