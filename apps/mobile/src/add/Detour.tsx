import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { backTo, PANEL_ROOM, PanelTop } from '#/ui/PanelTop'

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
        style={{ paddingTop: PANEL_ROOM.paddingTop, paddingHorizontal: 18 }}
      >
        <PanelTop title={title} back={backTo(onBack)} />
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
