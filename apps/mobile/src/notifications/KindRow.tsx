import { ChevronRight } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { Switch, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/**
 * One notification in its family's card: a tap on its name opens its panel,
 * its switch turns it on or off at once. `locked`: always on (security).
 */
export function KindRow({
  icon,
  color,
  title,
  line,
  on,
  locked = false,
  onSwitch,
  onOpen,
}: {
  icon: LucideIcon
  color: string
  title: string
  /** When and where, a few words. */
  line?: string
  on: boolean
  locked?: boolean
  onSwitch: (on: boolean) => void
  onOpen: () => void
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        minHeight: 60,
        gap: 10,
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
        <Disc icon={icon} color={color} />
        <View style={{ flex: 1 }}>
          <T weight={500} numberOfLines={2}>
            {title}
          </T>
          {line && (
            <T size={15.5} color={theme.muted} numberOfLines={1}>
              {line}
            </T>
          )}
        </View>
        <ChevronRight size={18} color={theme.muted} />
      </Press>
      <Switch
        accessibilityLabel={title}
        value={on}
        disabled={locked}
        trackColor={{ true: theme.primary, false: theme.track }}
        onValueChange={(next) => {
          haptic.key()
          onSwitch(next)
        }}
      />
    </View>
  )
}
