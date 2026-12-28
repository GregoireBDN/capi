import type { WelcomeStep } from '@capi/shared/welcome'
import { useState } from 'react'
import { View } from 'react-native'
import {
  choiceLength,
  choiceName,
  GuideList,
  GuideStepView,
} from '#/bank-guide/Guide'
import type { GuideChoice } from '#/bank-guide/Guide'
import { haptic } from '#/lib/haptics'
import { Card } from '#/ui/Card'
import { BankStep } from './BankStep'
import { Key, Title } from './parts'
import { Rise } from './Stage'

/**
 * « Où trouver mon fichier ? » on the welcome's own blue screen (#1594;
 * never a panel over the welcome): the banks, then the chosen one's drawn
 * screens on a white card. The last key opens the file picker, as
 * « Déposer un relevé ».
 */
export function GuideStep({
  reading,
  onFile,
  onBack,
}: {
  /** The file is being picked or sent. */
  reading: boolean
  onFile: () => void
  onBack: () => void
}) {
  const [choice, setChoice] = useState<GuideChoice | null>(null)
  const [step, setStep] = useState(0)
  const pick = (next: GuideChoice | null) => {
    setChoice(next)
    setStep(0)
  }
  const last = choice !== null && step === choiceLength(choice) - 1
  const back = () => {
    if (choice === null) return onBack()
    haptic.key()
    if (step > 0) setStep(step - 1)
    else pick(null)
  }
  return (
    <>
      <Rise at={0}>
        <Title title={choice === null ? 'Ta banque ?' : choiceName(choice)} />
      </Rise>
      <Rise at={1}>
        {choice === null ? (
          <GuideList onPick={pick} />
        ) : (
          <Card style={{ padding: 12 }}>
            <GuideStepView choice={choice} step={step} />
          </Card>
        )}
      </Rise>
      <View style={{ marginTop: 'auto', flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Key quiet label="Retour" onPress={back} />
        </View>
        {choice !== null && (
          <View style={{ flex: 1 }}>
            <Key
              label={last ? 'Déposer' : 'Suivant'}
              busy={reading}
              onPress={() => {
                if (last) return onFile()
                haptic.open()
                setStep(step + 1)
              }}
            />
          </View>
        )}
      </View>
    </>
  )
}

/**
 * The two screens beside the first one's ways: « Ta banque » to connect,
 * and the export guide. Nothing on any other step.
 */
export function AsideStep({
  step,
  reading,
  onFile,
  onLinked,
  onBack,
}: {
  step: WelcomeStep
  reading: boolean
  onFile: () => void
  onLinked: (connectionId: string) => void
  onBack: () => void
}) {
  if (step === 'bank') return <BankStep onLinked={onLinked} onBack={onBack} />
  if (step === 'guide')
    return <GuideStep reading={reading} onFile={onFile} onBack={onBack} />
  return null
}
