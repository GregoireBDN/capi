import { useEffect } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { KeyboardDock, useDockRoom } from './KeyboardDock'
import { LongPage, useLongPage } from './long-page'
import { PANEL_ROOM, PanelTop } from './PanelTop'

/**
 * A page of a panel that is a list without end: its search stays at the top
 * and its key at the foot, however far the list goes between them.
 */
export function PanelListPage({
  search,
  turn,
  foot,
  children,
  ...top
}: ComponentProps<typeof PanelTop> & {
  /** What stays at the top once the title is gone. */
  search: ReactNode
  /** Another list in its place (other words): read from its top. */
  turn: string
  /** One key. */
  foot: ReactNode
  children: ReactNode
}) {
  const theme = useTheme()
  const room = useDockRoom()
  const { ref, value, props } = useLongPage()
  useEffect(() => {
    ref.current?.scrollTo({ y: 0, animated: false })
  }, [ref, turn])
  return (
    <LongPage value={value}>
      <ScrollView
        ref={ref}
        {...props}
        stickyHeaderIndices={[1]}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          paddingTop: PANEL_ROOM.paddingTop,
          paddingBottom: room + 16,
        }}
      >
        <View style={{ paddingHorizontal: PANEL_ROOM.padding }}>
          <PanelTop {...top} />
        </View>
        <View
          style={{
            paddingHorizontal: PANEL_ROOM.padding,
            paddingVertical: 12,
            backgroundColor: theme.panel,
          }}
        >
          {search}
        </View>
        <View style={{ paddingHorizontal: PANEL_ROOM.padding }}>
          {children}
        </View>
      </ScrollView>
      <KeyboardDock solid>{foot}</KeyboardDock>
    </LongPage>
  )
}
