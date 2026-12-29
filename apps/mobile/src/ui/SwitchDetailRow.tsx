import { ChevronRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { ink, pale, useTheme } from '#/lib/theme'
import { Press } from './Press'
import { T } from './T'
import { Toggle } from './Toggle'

/**
 * A subject, or one notification of a subject: under the name, a small
 * button of its own says what is set and opens it (the owner, 2026-12-29: a
 * bare › before a switch did not look like something to tap). The switch
 * turns it on or off at once. `locked`: always on (security).
 */
export function SwitchDetailRow({
  leading,
  title,
  open,
  on,
  locked = false,
  onSwitch,
  onOpen,
}: {
  /** In front: a subject's tile. */
  leading?: ReactNode
  title: string
  /** The button's words: « 4 sur 7 », « 10 h, le samedi ». */
  open: string
  on: boolean
  locked?: boolean
  onSwitch: (on: boolean) => void
  onOpen: () => void
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        minHeight: 74,
        gap: 12,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Press
        sink={0.98}
        accessibilityLabel={`${title}, ${open}`}
        accessibilityHint="Ouvre ses réglages"
        onPress={() => {
          haptic.open()
          onOpen()
        }}
        style={{
          flex: 1,
          minHeight: 74,
          gap: 13,
          paddingVertical: 8,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        {leading}
        <View style={{ flex: 1, gap: 4, alignItems: 'flex-start' }}>
          <T weight={500} numberOfLines={2}>
            {title}
          </T>
          <View
            style={{
              maxWidth: '100%',
              borderRadius: 14,
              paddingVertical: 3,
              paddingLeft: 11,
              paddingRight: 7,
              gap: 2,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: pale(theme.primary, theme.card, theme),
            }}
          >
            <T
              size={15}
              weight={600}
              color={ink(theme.primary, theme)}
              numberOfLines={2}
              style={{ flexShrink: 1 }}
            >
              {open}
            </T>
            <ChevronRight size={15} color={ink(theme.primary, theme)} />
          </View>
        </View>
      </Press>
      <Toggle label={title} value={on} disabled={locked} onChange={onSwitch} />
    </View>
  )
}
