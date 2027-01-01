import type { ReactNode } from 'react'
import { KeyboardAvoidingView, ScrollView, View } from 'react-native'
import Animated, {
  Easing,
  FadeInDown,
  useReducedMotion,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useOpening } from '#/lib/opening'
import { SurfaceContext, useTheme } from '#/lib/theme'
import { STRIP } from '#/nav/ServerStrip'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { Wordmark } from '#/ui/Wordmark'

const WIDEST = 440

/**
 * A part of a signed-out screen: unseen under the opening's cover, it comes
 * up once the name has landed, after the parts before it.
 */
function Arrives({ at, children }: { at: number; children: ReactNode }) {
  const { covered } = useOpening()
  const still = useReducedMotion()
  if (covered) return <View style={{ opacity: 0 }}>{children}</View>
  return (
    <Animated.View
      entering={
        still
          ? undefined
          : FadeInDown.delay(at * 70)
              .duration(520)
              .easing(Easing.bezier(0.2, 0.8, 0.2, 1))
      }
    >
      {children}
    </Animated.View>
  )
}

/**
 * A signed-out screen, the owner's « Tout bleu » (2026-12-30), as on the
 * web: the whole screen in the action colour, the name, then what it asks.
 * The sign-in (`bare`) is straight on the blue, the name in large above and
 * its keys low; the others are a white card. It rises with the keyboard.
 */
export function AuthFrame(props: {
  title?: string
  children: ReactNode
  /** Under the card: quiet buttons. */
  foot?: ReactNode
  /** No card: the fields and keys are on the blue itself. */
  bare?: boolean
  /** Said under the name, on the blue: a greeting (#1893). */
  line?: string
}) {
  return (
    <SurfaceContext.Provider value="blue">
      <Screen {...props} />
    </SurfaceContext.Provider>
  )
}

function Screen({
  title,
  children,
  foot,
  bare = false,
  line,
}: Parameters<typeof AuthFrame>[0]) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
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
          <View
            style={{
              flexGrow: bare ? 1 : 0,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
            }}
          >
            <Wordmark width={bare ? 260 : 150} />
            {line && (
              <T
                size={27}
                weight={600}
                accessibilityRole="header"
                style={{ textAlign: 'center' }}
              >
                {line}
              </T>
            )}
            {bare && (
              <Arrives at={0}>
                <T color={theme.muted}>Tes comptes, d’un coup d’œil.</T>
              </Arrives>
            )}
          </View>
          <Arrives at={1}>
            {bare ? (
              <View style={{ gap: 14 }}>{children}</View>
            ) : (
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
            )}
          </Arrives>
          {foot && (
            <Arrives at={2}>
              <View style={{ gap: 4 }}>{foot}</View>
            </Arrives>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

/** Why it did not pass, under the fields. */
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
