import { router } from 'expo-router'
import { ArrowLeft, ArrowRight, ChevronLeft, FileUp } from 'lucide-react-native'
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
  const guide = useGuide(asked?.bankName)
  const { at, last, choice, asks } = guide
  // On a very narrow phone the name needs the room beside « Ouvrir ».
  const roomy = useWindowDimensions().width > 350
  const next = () => {
    if (!last) {
      haptic.open()
      return guide.next()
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
                guide.back()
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
          {choice !== null && choice !== 'other' && roomy && (
            <GuideMark guide={choice} />
          )}
          <View style={{ flex: 1, gap: 1 }}>
            <T
              // A long name keeps whole beside « Ouvrir ».
              size={at && choiceName(at.choice).length > 12 ? 18 : 22}
              weight={600}
              accessibilityRole="header"
              numberOfLines={2}
            >
              {choice === null ? 'Ta banque ?' : choiceName(choice)}
            </T>
            {guide.placeWords && (
              <T size={14} weight={500} color={theme.muted}>
                {guide.placeWords}
              </T>
            )}
          </View>
          <GuideOpen at={at} />
        </View>
        {at && <GuideStepView at={at} />}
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
