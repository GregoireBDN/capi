import { router } from 'expo-router'
import { ArrowLeft, ArrowRight, FileUp } from 'lucide-react-native'
import { ScrollView, View, useWindowDimensions } from 'react-native'
import { guideAsked } from '#/bank-guide/ask-guide'
import {
  GuideList,
  GuideMark,
  GuideOpen,
  GuideStepView,
} from '#/bank-guide/Guide'
import { GuidePlaces } from '#/bank-guide/PlaceChoice'
import { choiceName, useGuide } from '#/bank-guide/use-guide'
import { haptic } from '#/lib/haptics'
import { Button } from '#/ui/Button'
import { Sheet } from '#/ui/Sheet'
import { backTo, PANEL_ROOM, PanelTop } from '#/ui/PanelTop'

/** The panel has gone down before the phone's file picker comes up. */
const PANEL_GONE_MS = 450

/**
 * `/guide-banque` (#1594), « Où trouver mon fichier ? »: the banks, then
 * the chosen bank's drawn screens one by one; the last is Capi's own and
 * its key hands over to the file picker. An account whose bank has a guide
 * opens on it.
 */
export default function BankGuidePanel() {
  const asked = guideAsked()
  const guide = useGuide(asked?.bankName)
  const { at, last, choice, asks } = guide
  // On a very narrow phone the name needs the room beside « Ouvrir ».
  const roomy = useWindowDimensions().width > 350
  /** To the phone's file picker, the panel gone. */
  const choose = () => {
    haptic.key()
    router.back()
    setTimeout(() => asked?.onDrop(), PANEL_GONE_MS)
  }
  const next = () => {
    if (!last) {
      haptic.open()
      return guide.next()
    }
    choose()
  }
  return (
    <Sheet>
      <ScrollView
        contentContainerStyle={{
          ...PANEL_ROOM,
          paddingBottom: 24,
        }}
      >
        <PanelTop
          title={choice === null ? 'Ta banque ?' : choiceName(choice)}
          about={guide.placeWords ?? undefined}
          leading={
            choice !== null &&
            choice !== 'other' &&
            roomy && <GuideMark guide={choice} />
          }
          end={at && at.choice !== 'other' && <GuideOpen at={at} />}
          back={backTo(
            choice === null
              ? undefined
              : () => {
                  guide.back()
                },
          )}
        />
        {at && <GuideStepView at={at} onFile={choose} />}
        {asks && <GuidePlaces guide={asks} onPick={guide.setPlace} />}
        {choice === null && <GuideList onPick={guide.pick} />}
      </ScrollView>
      {at !== null && (
        <View
          style={{
            gap: 8,
            flexDirection: 'row',
            paddingHorizontal: 18,
            paddingBottom: 34,
          }}
        >
          <View style={{ flex: 1 }}>
            <Button
              kind="quiet"
              icon={ArrowLeft}
              label="Précédent"
              onPress={() => {
                haptic.key()
                guide.back()
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              icon={last ? FileUp : ArrowRight}
              label={last ? 'Déposer' : 'Suivant'}
              onPress={next}
            />
          </View>
        </View>
      )}
    </Sheet>
  )
}
