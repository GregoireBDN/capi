import { ChevronLeft } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'

/**
 * A page of a budget's panel: what heads it (a ‹ back to the page before, a
 * badge, its name, a key at the end), then its content, which scrolls under
 * the keys docked at the panel's foot.
 */
export function PanelPage({
  title,
  titleLines = 1,
  leading,
  end,
  back,
  foot = 60,
  children,
}: {
  title: string
  /** A name kept whole takes more than one line. */
  titleLines?: number
  /** Before the name: a category's disc. */
  leading?: ReactNode
  end?: ReactNode
  /** The page before: what ‹ says to VoiceOver, and where it goes. */
  back?: { label: string; onPress: () => void }
  /** The room under the content, for the keys docked over it. */
  foot?: number
  children: ReactNode
}) {
  return (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        padding: 18,
        paddingTop: 30,
        paddingBottom: foot,
        gap: 16,
      }}
    >
      <View
        style={{
          minHeight: 44,
          gap: 10,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        {back && (
          <RoundKey
            kind="card"
            label={back.label}
            icon={ChevronLeft}
            onPress={() => {
              haptic.key()
              back.onPress()
            }}
          />
        )}
        {leading}
        <T
          size={22}
          weight={600}
          accessibilityRole="header"
          numberOfLines={titleLines}
          style={{ flex: 1 }}
        >
          {title}
        </T>
        {end}
      </View>
      {children}
    </ScrollView>
  )
}
