import type { ComponentProps, ReactNode } from 'react'
import { ScrollView } from 'react-native'
import type { ScrollViewProps } from 'react-native'
import { PANEL_ROOM, PanelTop } from './PanelTop'

/**
 * A page of a panel: its top (`PanelTop`), then its content, which scrolls
 * under the keys docked at the panel's foot.
 */
export function PanelPage({
  foot = 60,
  still = false,
  fill = false,
  measures,
  children,
  ...top
}: ComponentProps<typeof PanelTop> & {
  /** Room left under the last block: more over a dock of keys. */
  foot?: number
  /** A row is held: the page must not scroll under it. */
  still?: boolean
  /** What grows in it takes the room down to `foot`. */
  fill?: boolean
  /** Told how tall the page and what it holds are (`usePageFits`). */
  measures?: Pick<ScrollViewProps, 'onLayout' | 'onContentSizeChange'>
  children: ReactNode
}) {
  return (
    <ScrollView
      {...measures}
      scrollEnabled={!still}
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        ...PANEL_ROOM,
        paddingBottom: foot,
        flexGrow: fill ? 1 : undefined,
      }}
    >
      <PanelTop {...top} />
      {children}
    </ScrollView>
  )
}
