import { bankGuideFor } from '@capi/shared/bank-guides'
import { router } from 'expo-router'
import { ArrowRight, ChevronLeft, FileUp } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { guideAsked } from '#/bank-guide/ask-guide'
import {
  choiceLength,
  choiceName,
  GuideList,
  GuideStepView,
} from '#/bank-guide/Guide'
import type { GuideChoice } from '#/bank-guide/Guide'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Press } from '#/ui/Press'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

/** The panel has gone down before the phone's file picker comes up. */
const PANEL_GONE_MS = 450

/**
 * `/guide-banque` (#1594), « Où trouver mon fichier ? »: the banks, then
 * the chosen bank's drawn screens one by one; the last is Capi's own and
 * its key hands over to the file picker. An account whose bank has a guide
 * opens on it.
 */
export default function BankGuidePanel() {
  const theme = useTheme()
  const asked = guideAsked()
  const [choice, setChoice] = useState<GuideChoice | null>(() =>
    bankGuideFor(asked?.bankName),
  )
  const [step, setStep] = useState(0)
  const pick = (next: GuideChoice | null) => {
    setChoice(next)
    setStep(0)
  }
  const last = choice !== null && step === choiceLength(choice) - 1
  const next = () => {
    if (!last) {
      haptic.open()
      return setStep(step + 1)
    }
    haptic.key()
    router.back()
    setTimeout(() => asked?.onDrop(), PANEL_GONE_MS)
  }
  return (
    <Sheet>
      <ScrollView
        contentContainerStyle={{
          padding: 18,
          paddingTop: 30,
          paddingBottom: 24,
          gap: 16,
        }}
      >
        <View
          style={{
            minHeight: 44,
            gap: 8,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          {choice !== null && (
            <Press
              accessibilityLabel="Retour"
              onPress={() => {
                haptic.key()
                if (step > 0) setStep(step - 1)
                else pick(null)
              }}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                marginLeft: -6,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.card,
              }}
            >
              <ChevronLeft size={22} color={theme.foreground} />
            </Press>
          )}
          <T
            size={22}
            weight={600}
            accessibilityRole="header"
            numberOfLines={1}
            style={{ flex: 1 }}
          >
            {choice === null ? 'Ta banque ?' : choiceName(choice)}
          </T>
        </View>
        {choice === null ? (
          <GuideList onPick={pick} />
        ) : (
          <GuideStepView choice={choice} step={step} />
        )}
      </ScrollView>
      {choice !== null && (
        <View style={{ paddingHorizontal: 18, paddingBottom: 34 }}>
          <Button
            icon={last ? FileUp : ArrowRight}
            label={last ? 'Déposer un relevé' : 'Suivant'}
            onPress={next}
          />
        </View>
      )}
    </Sheet>
  )
}
