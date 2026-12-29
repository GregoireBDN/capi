import type { WelcomeStep } from '@capi/shared/welcome'
import { View } from 'react-native'
import {
  GuideList,
  GuideMark,
  GuideOpen,
  GuideStepView,
} from '#/bank-guide/Guide'
import { GuidePlaces } from '#/bank-guide/PlaceChoice'
import { choiceName, useGuide } from '#/bank-guide/use-guide'
import { haptic } from '#/lib/haptics'
import { Card } from '#/ui/Card'
import { BankStep } from './BankStep'
import { Key, Title } from './parts'
import { Foot, Rise } from './Stage'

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
  const guide = useGuide()
  const { at, last, choice, asks } = guide
  const back = () => {
    if (choice === null) return onBack()
    haptic.key()
    guide.back()
  }
  return (
    <>
      <Rise at={0}>
        <Title
          mark={
            choice !== null && choice !== 'other' ? (
              <GuideMark guide={choice} />
            ) : undefined
          }
          title={choice === null ? 'Ta banque ?' : choiceName(choice)}
          note={guide.placeWords ?? undefined}
        />
      </Rise>
      <Rise at={1}>
        {at && (
          <Card style={{ padding: 12 }}>
            <GuideStepView at={at} />
          </Card>
        )}
        {at && !last && (
          <View style={{ marginTop: 16 }}>
            <GuideOpen at={at} onBlue />
          </View>
        )}
        {asks && <GuidePlaces guide={asks} onPick={guide.setPlace} />}
        {choice === null && <GuideList onPick={guide.pick} />}
      </Rise>
      <Foot>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Key quiet label={at ? 'Précédent' : 'Retour'} onPress={back} />
          </View>
          {at !== null && (
            <View style={{ flex: 1 }}>
              <Key
                label={last ? 'Déposer' : 'Suivant'}
                busy={reading}
                onPress={() => {
                  if (last) return onFile()
                  haptic.open()
                  guide.next()
                }}
              />
            </View>
          )}
        </View>
      </Foot>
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
