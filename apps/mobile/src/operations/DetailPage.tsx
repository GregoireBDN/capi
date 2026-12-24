import { ChevronLeft } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'

/** The room around a page of the operation's panel. */
/** Its foot clears « Enregistrer » and « Supprimer » under it. */
export const ROOM = { padding: 18, paddingTop: 30, paddingBottom: 250, gap: 16 }

/** A page of the same panel, opened from a line: ‹ goes back to the editor. */
export function DetailPage({
  title,
  back = 'Retour à l’opération',
  onBack,
  children,
}: {
  title: string
  /** What ‹ says to VoiceOver. */
  back?: string
  onBack: () => void
  children: ReactNode
}) {
  return (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ ...ROOM, paddingBottom: 60 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <RoundKey
          kind="card"
          label={back}
          icon={ChevronLeft}
          onPress={() => {
            haptic.key()
            onBack()
          }}
        />
        <T size={22} weight={600} accessibilityRole="header">
          {title}
        </T>
      </View>
      {children}
    </ScrollView>
  )
}
