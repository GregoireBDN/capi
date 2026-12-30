import type { WelcomeStep } from '@capi/shared/welcome'
import { FileUp } from 'lucide-react-native'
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
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { BankStep } from './BankStep'
import { Key, Title, Way } from './parts'
import { Foot, Rise } from './Stage'

/**
 * « Déposer un relevé » on the welcome's own blue screens (#1594; never a
 * panel over the welcome): the banks, where the file is (its site, its
 * app, or « J’ai déjà mon fichier »), then the chosen bank's drawn
 * screens on a white card. The last key opens the file picker; the file
 * goes to an account at that bank.
 */
export function GuideStep({
  reading,
  onFile,
  onBack,
}: {
  /** The file is being picked or sent. */
  reading: boolean
  /** The picker opens; its bank's name (none for « Autre banque »). */
  onFile: (bank?: string) => void
  onBack: () => void
}) {
  const theme = useTheme()
  const guide = useGuide()
  const { at, last, choice, asks } = guide
  const pick = () =>
    onFile(choice && choice !== 'other' ? choice.name : undefined)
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
        {asks && (
          <View style={{ gap: 8 }}>
            <GuidePlaces guide={asks} onPick={guide.setPlace} />
            <Way
              icon={FileUp}
              label="J’ai déjà mon fichier"
              color={theme.primary}
              busy={reading}
              onPress={pick}
            />
          </View>
        )}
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
                  if (last) return pick()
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
  onFile: (bank?: string) => void
  onLinked: (connectionId: string) => void
  onBack: () => void
}) {
  if (step === 'bank') return <BankStep onLinked={onLinked} onBack={onBack} />
  if (step === 'guide')
    return <GuideStep reading={reading} onFile={onFile} onBack={onBack} />
  return null
}
