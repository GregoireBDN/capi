import { ChevronLeft } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'

/**
 * A screen the steps open in the same panel (who paid, who shares it, my
 * part): its « ‹ » goes back to the step, and a panel never opens another.
 */
export function Detour({
  title,
  onBack,
  dock,
  children,
}: {
  title: string
  onBack: () => void
  /** Its one key, at the foot: a `SaveDock`. */
  dock?: ReactNode
  children: ReactNode
}) {
  return (
    <View style={{ flex: 1 }}>
      <View
        style={{
          paddingTop: 22,
          paddingHorizontal: 14,
          gap: 10,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <RoundKey
          label="Retour"
          icon={ChevronLeft}
          kind="card"
          onPress={() => {
            haptic.key()
            onBack()
          }}
        />
        <T
          size={21}
          weight={600}
          accessibilityRole="header"
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {title}
        </T>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          padding: 18,
          paddingBottom: dock ? 110 : 40,
          gap: 16,
        }}
      >
        {children}
      </ScrollView>
      {dock}
    </View>
  )
}
