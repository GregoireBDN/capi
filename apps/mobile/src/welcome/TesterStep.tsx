import { TESTER_SIGN_UP } from '@capi/shared/privacy'
import { useState } from 'react'
import { ScrollView, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { haptic } from '#/lib/haptics'
import { T } from '#/ui/T'
import { useInk } from './ink'
import { Key } from './parts'
import { Drifts, Rise } from './Stage'
import { TesterDot } from './TesterDot'

const WIDEST = 460
const { steps } = TESTER_SIGN_UP

/**
 * What a tester is told before the account exists (#1523), one idea a screen
 * in the welcome's blue, as on the web (the owner's « Le point de Capi »,
 * 2026-12-29): thank you, what is seen of them and why, what never is, and
 * how to send a word (#1845). The dot of Capi's « i » plays each one; the
 * last key opens the account.
 */
export function TesterStep({ onNext }: { onNext: () => void }) {
  const ink = useInk()
  const insets = useSafeAreaInsets()
  const [step, setStep] = useState(0)
  const last = step === steps.length - 1
  const shown = steps[step]
  const note = 'note' in shown ? shown.note : null
  return (
    <View style={{ flex: 1, backgroundColor: ink.page, overflow: 'hidden' }}>
      <Drifts />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          alignSelf: 'center',
          width: '100%',
          maxWidth: WIDEST,
          paddingTop: insets.top + 10,
          paddingBottom: insets.bottom + 10,
        }}
      >
        <View style={{ flex: 1, minHeight: 190 }}>
          <TesterDot act={step} />
        </View>
        <View style={{ paddingHorizontal: 22 }}>
          <Progress step={step} />
          <Words key={step} step={step} />
          <Key
            label={shown.go}
            onPress={() => {
              haptic.key()
              if (last) onNext()
              else setStep(step + 1)
            }}
          />
          <View
            // Its line is kept on every screen: the key never moves.
            style={{ opacity: note ? 1 : 0, paddingTop: 10 }}
            accessibilityElementsHidden={!note}
            importantForAccessibility={note ? 'auto' : 'no-hide-descendants'}
          >
            <T size={16} color={ink.soft} style={{ textAlign: 'center' }}>
              {note ?? ' '}
            </T>
          </View>
        </View>
      </ScrollView>
    </View>
  )
}

/** One screen's words, as tall for them all: the key never moves. */
function Words({ step }: { step: number }) {
  const ink = useInk()
  const small = useWindowDimensions().width < 360
  const { title, text } = steps[step]
  const size = small ? 28 : 38
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ minHeight: small ? 156 : 192, paddingBottom: 16 }}
    >
      <Rise at={0}>
        <T
          size={size}
          weight={700}
          color={ink.text}
          accessibilityRole="header"
          maxFontSizeMultiplier={1.05}
          style={{ letterSpacing: size * -0.035, lineHeight: size * 1.06 }}
        >
          {title.join('\n')}
        </T>
      </Rise>
      <Rise at={1}>
        <T
          size={small ? 17 : 20}
          color={ink.soft}
          maxFontSizeMultiplier={1.1}
          style={{ marginTop: 10, lineHeight: small ? 24 : 27 }}
        >
          {text.join('\n')}
        </T>
      </Rise>
    </View>
  )
}

/** Where one is of them. */
function Progress({ step }: { step: number }) {
  const ink = useInk()
  return (
    <View
      accessible
      accessibilityLabel={`Étape ${step + 1} sur ${steps.length}`}
      style={{ flexDirection: 'row', gap: 7, paddingBottom: 18 }}
    >
      {steps.map(({ title }, at) => (
        <View
          key={title[0]}
          style={{
            height: 7,
            width: at === step ? 26 : 7,
            borderRadius: 4,
            backgroundColor: at === step ? ink.text : ink.track,
          }}
        />
      ))}
    </View>
  )
}
