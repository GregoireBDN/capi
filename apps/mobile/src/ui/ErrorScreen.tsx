import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { Image, ScrollView, View } from 'react-native'
import { ERROR_TITLES } from '#/lib/error-kind'
import type { ErrorKind } from '#/lib/error-kind'
import { useTheme } from '#/lib/theme'
import { usageFailed } from '#/lib/usage'
import { ERROR_ART } from './error-art'
import { T } from './T'

const ART_RATIO = 1.5

/** The scene of `kind`, in the colours of the theme shown. */
export function ErrorArt({
  kind,
  width = 240,
}: {
  kind: ErrorKind
  width?: number
}) {
  const theme = useTheme()
  return (
    <Image
      source={ERROR_ART[kind][theme.dark ? 'dark' : 'light']}
      accessible={false}
      style={{ width, height: width / ART_RATIO, alignSelf: 'center' }}
    />
  )
}

/** A whole screen in error: its scene, a few words, one button. */
export function ErrorScreen({
  kind,
  title = ERROR_TITLES[kind],
  note,
  children,
}: {
  kind: ErrorKind
  title?: string
  /** One short line, when it helps getting out of it. */
  note?: string
  /** One `Button`, at most a quiet second one. */
  children?: ReactNode
}) {
  const theme = useTheme()
  // What stops a tester (#1681): its kind, nothing of the error.
  useEffect(() => usageFailed(kind), [kind])
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 18,
        padding: 32,
      }}
    >
      <ErrorArt kind={kind} />
      <T
        size={27}
        weight={600}
        accessibilityRole="header"
        style={{ textAlign: 'center' }}
      >
        {title}
      </T>
      {note && (
        <T color={theme.muted} style={{ textAlign: 'center' }}>
          {note}
        </T>
      )}
      {children && (
        <View style={{ alignSelf: 'stretch', gap: 8, marginTop: 6 }}>
          {children}
        </View>
      )}
    </ScrollView>
  )
}
