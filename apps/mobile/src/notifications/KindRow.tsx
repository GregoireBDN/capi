import { ChevronRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { Toggle } from '#/ui/Toggle'

/**
 * A subject, or one notification of a subject: a tap on its name opens what
 * is behind it, its switch turns it on or off at once. `locked`: always on
 * (security).
 */
export function KindRow({
  leading,
  title,
  line,
  on,
  locked = false,
  onSwitch,
  onOpen,
}: {
  /** In front: a subject's tile. */
  leading?: ReactNode
  title: string
  /** When and where, a few words. */
  line?: string
  on: boolean
  locked?: boolean
  onSwitch: (on: boolean) => void
  onOpen: () => void
}) {
  const theme = useTheme()
  // A 320-point phone keeps the width for the name.
  const narrow = useWindowDimensions().width < 360
  return (
    <View
      style={{
        minHeight: 60,
        gap: 10,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Press
        sink={0.98}
        accessibilityLabel={line ? `${title}, ${line}` : title}
        accessibilityHint="Ouvre ses réglages"
        onPress={() => {
          haptic.open()
          onOpen()
        }}
        style={{
          flex: 1,
          minHeight: 60,
          gap: 13,
          paddingVertical: 8,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        {leading}
        <View style={{ flex: 1 }}>
          <T weight={500} numberOfLines={2}>
            {title}
          </T>
          {line && (
            <T size={15.5} color={theme.muted} numberOfLines={2}>
              {line}
            </T>
          )}
        </View>
        {!narrow && <ChevronRight size={18} color={theme.muted} />}
      </Press>
      <Toggle label={title} value={on} disabled={locked} onChange={onSwitch} />
    </View>
  )
}
