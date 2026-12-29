import type { ReactNode } from 'react'
import { ScrollView } from 'react-native'
import { PANEL_ROOM } from '#/ui/PanelTop'

/** The page of a money panel (#1631): its `MoneyCard`, then what is chosen. */
export function MoneyPage({
  foot,
  children,
}: {
  /** Room left under the last block, over the keys. */
  foot: number
  children: ReactNode
}) {
  return (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      // Typing hides the fields under the card: they can be scrolled to.
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        ...PANEL_ROOM,
        paddingBottom: foot,
      }}
    >
      {children}
    </ScrollView>
  )
}
